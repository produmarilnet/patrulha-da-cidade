-- Patrulha da Cidade — estrutura inicial.

-- ── Clientes ───────────────────────────────────────────────────────────────
create table clientes (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null check (length(trim(nome)) > 0),
  documento       text check (documento ~ '^(\d{11}|\d{14})$'), -- CPF ou CNPJ, só números
  telefone        text,
  email           text,
  endereco        text,
  dia_vencimento  int not null default 10 check (dia_vencimento between 1 and 28),
  -- quantos dias depois do vencimento o acesso às câmeras é suspenso
  dias_tolerancia int not null default 5 check (dias_tolerancia between 0 and 60),
  bloqueado       boolean not null default false, -- suspenso à mão
  ativo           boolean not null default true,
  observacoes     text,
  criado_em       timestamptz not null default now()
);
create unique index clientes_documento_uq on clientes (documento) where documento is not null;

-- ── Usuários e login ───────────────────────────────────────────────────────
--   admin      → tudo
--   financeiro → clientes, assinaturas e cobrança (não vê as câmeras)
--   tecnico    → locais e câmeras
--   monitor    → só assiste (todas as câmeras)
--   cliente    → só as câmeras da assinatura dele
create table usuarios (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  email       text not null unique,
  senha_hash  text not null,
  papel       text not null check (papel in ('admin', 'financeiro', 'tecnico', 'monitor', 'cliente')),
  cliente_id  uuid references clientes(id),
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now(),
  check ((papel = 'cliente') = (cliente_id is not null))
);
create index usuarios_cliente_idx on usuarios (cliente_id);

create table sessoes (
  token_hash  text primary key,
  usuario_id  uuid not null references usuarios(id) on delete cascade,
  expira_em   timestamptz not null,
  criado_em   timestamptz not null default now()
);
create index sessoes_usuario_idx on sessoes (usuario_id);

-- Senha errada muitas vezes seguidas: o email espera uns minutos.
create table tentativas_login (
  email text not null,
  em    timestamptz not null default now()
);
create index tentativas_login_idx on tentativas_login (email, em);

-- ── Locais e câmeras ───────────────────────────────────────────────────────
create table locais (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(trim(nome)) > 0),
  cidade        text,
  -- preço sugerido por câmera ao mês; a assinatura guarda o valor combinado
  preco_camera  numeric(10,2) not null default 0 check (preco_camera >= 0),
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now()
);
create unique index locais_nome_uq on locais (lower(nome), lower(coalesce(cidade, '')));

create table cameras (
  id              uuid primary key default gen_random_uuid(),
  -- nome dela no servidor de vídeo; sorteado, para não dar para adivinhar
  codigo          text not null unique check (codigo ~ '^cam_[a-z0-9]{12}$'),
  nome            text not null check (length(trim(nome)) > 0),
  local_id        uuid not null references locais(id),
  -- busca: o servidor puxa da câmera (RTSP) | envio: a câmera manda para nós (RTMP)
  modo            text not null check (modo in ('busca', 'envio')),
  rtsp_cifrado    text, -- o endereço RTSP leva a senha da câmera: fica cifrado
  chave_cifrada   text, -- senha que a câmera usa para enviar
  -- quem é o dono do equipamento (vazio = nossa)
  dono_cliente_id uuid references clientes(id),
  -- assinantes: qualquer assinante do local pode escolher | privada: só o dono
  visibilidade    text not null default 'assinantes' check (visibilidade in ('assinantes', 'privada')),
  gravar          boolean not null default true,
  dias_gravacao   int not null default 7 check (dias_gravacao between 1 and 365),
  ativa           boolean not null default true,
  -- situação vista no servidor de vídeo (a rotina atualiza a cada minuto)
  online          boolean not null default false,
  online_mudou_em timestamptz,
  observacoes     text,
  criado_em       timestamptz not null default now(),
  check (visibilidade <> 'privada' or dono_cliente_id is not null),
  check ((modo = 'busca' and rtsp_cifrado is not null) or (modo = 'envio' and chave_cifrada is not null))
);
create index cameras_local_idx on cameras (local_id);

-- ── Assinaturas: um local + uma quantidade de câmeras ──────────────────────
create table assinaturas (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references clientes(id),
  local_id      uuid not null references locais(id),
  quantidade    int not null check (quantidade between 1 and 500),
  valor_mensal  numeric(10,2) not null check (valor_mensal >= 0),
  -- quantos dias para trás ele pode ver a gravação (0 = só ao vivo)
  dias_gravacao int not null default 7 check (dias_gravacao between 0 and 365),
  inicio        date not null,
  ativa         boolean not null default true,
  criado_em     timestamptz not null default now()
);
create unique index assinaturas_uma_por_local on assinaturas (cliente_id, local_id) where ativa;

-- As câmeras que o cliente escolheu dentro da assinatura.
create table assinatura_cameras (
  assinatura_id uuid not null references assinaturas(id) on delete cascade,
  camera_id     uuid not null references cameras(id),
  escolhida_em  timestamptz not null default now(),
  primary key (assinatura_id, camera_id)
);
create index assinatura_cameras_camera_idx on assinatura_cameras (camera_id);

-- ── Cobrança ───────────────────────────────────────────────────────────────
create table mensalidades (
  id              uuid primary key default gen_random_uuid(),
  cliente_id      uuid not null references clientes(id),
  competencia     date not null check (extract(day from competencia) = 1),
  vencimento      date not null,
  valor           numeric(10,2) not null check (valor > 0),
  itens           jsonb not null default '[]', -- fotografia: local, quantidade, valor
  situacao        text not null default 'aberta' check (situacao in ('aberta', 'paga', 'cancelada')),
  paga_em         date,
  valor_pago      numeric(10,2),
  forma           text,
  -- boleto da Cora
  cora_chave      uuid not null default gen_random_uuid(), -- repetir o pedido não duplica o boleto
  cora_id         text unique,
  cora_situacao   text,
  linha_digitavel text,
  boleto_url      text,
  pix             text,
  cora_erro       text,
  criado_em       timestamptz not null default now()
);
create unique index mensalidades_uma_por_mes on mensalidades (cliente_id, competencia) where situacao <> 'cancelada';
create index mensalidades_abertas_idx on mensalidades (vencimento) where situacao = 'aberta';

-- ── Registro de quem assistiu o quê ────────────────────────────────────────
create table acessos_video (
  id         bigint generated always as identity primary key,
  usuario_id uuid not null references usuarios(id),
  camera_id  uuid not null references cameras(id),
  tipo       text not null check (tipo in ('ao_vivo', 'gravacao')),
  trecho_em  timestamptz, -- na gravação, o momento assistido
  em         timestamptz not null default now()
);
create index acessos_video_camera_idx on acessos_video (camera_id, em desc);

-- ── Situação do cliente ────────────────────────────────────────────────────
create view v_clientes as
select c.*,
  a.assinaturas, a.quantidade, a.valor_mensal,
  m.vencida_desde,
  coalesce(m.vencida_desde + c.dias_tolerancia < (now() at time zone 'America/Sao_Paulo')::date, false) as suspenso_por_atraso,
  (not c.ativo or c.bloqueado
    or coalesce(m.vencida_desde + c.dias_tolerancia < (now() at time zone 'America/Sao_Paulo')::date, false)) as suspenso
from clientes c
left join lateral (
  select count(*)::int as assinaturas, coalesce(sum(quantidade), 0)::int as quantidade,
         coalesce(sum(valor_mensal), 0) as valor_mensal
  from assinaturas where cliente_id = c.id and ativa
) a on true
left join lateral (
  select min(vencimento) as vencida_desde from mensalidades
  where cliente_id = c.id and situacao = 'aberta'
    and vencimento < (now() at time zone 'America/Sao_Paulo')::date
) m on true;

-- ── O DIREITO DE VER ───────────────────────────────────────────────────────
-- A única fonte da verdade: tela, vídeo ao vivo e gravação perguntam aqui.
-- Precisa de tudo junto: cliente em dia, assinatura ativa, câmera ativa, câmera
-- (ainda) no local da assinatura, dentro da quantidade e, se privada, do dono.
create view v_direitos as
select cliente_id, camera_id, dias_gravacao from (
  select a.cliente_id, ac.camera_id, a.dias_gravacao, a.quantidade,
    row_number() over (partition by a.id order by ac.escolhida_em, ac.camera_id) as posicao
  from assinaturas a
  join v_clientes c on c.id = a.cliente_id and not c.suspenso
  join assinatura_cameras ac on ac.assinatura_id = a.id
  join cameras cam on cam.id = ac.camera_id
    and cam.ativa and cam.local_id = a.local_id
    and (cam.visibilidade = 'assinantes' or cam.dono_cliente_id = a.cliente_id)
  where a.ativa
) x where posicao <= quantidade;
