# Instruções do projeto

## Regra principal: sempre commitar e pushar

Terminou a tarefa: `git status` (conferir que nada com senha entra), `git add -A`,
`git commit -m "tipo(escopo): descrição em português"`, `git push`.

## O que é

**Patrulha da Cidade** — câmeras de vigilância nossas e de clientes, ao vivo e gravadas, por
assinatura mensal (pedido do dono em 29/12/2026). Sistema próprio, com banco próprio. A base
(login, menu, cadastro passo a passo, migrations na partida) veio do Cerealista.

Decisões do dono (29/12/2026): câmeras pelos dois caminhos (RTSP na rede da ILNET e RTMP de outra
internet); gravação em servidor novo só para vídeo; assinatura = **local + quantidade, e o cliente
escolhe quais**; boleto/Pix da Cora desde o início.

## Regras que não podem quebrar

- **Quem vê o quê sai de um lugar só:** a view `v_direitos` (cliente) e `camerasVisiveis` /
  `podeAssistir` em `lib/direitos.ts`. Tela, ao vivo e gravação passam por ali. Nunca listar
  câmera para cliente por outra consulta.
- **Câmera privada** (`visibilidade = 'privada'`): só o dono escolhe e vê; para os outros
  clientes ela não existe. Administrador, técnico e monitoramento veem todas. Financeiro não vê.
- Todo acesso a vídeo fica em `acessos_video`.
- Endereço RTSP e chave de envio ficam cifrados (`lib/segredo.ts`) e não vão para o navegador
  (exceção: a chave de envio, na tela da câmera, para o técnico).
- Mudou o direito de alguém: chamar `cortarAoVivoDoCliente` ou `derrubarAoVivo`. O MediaMTX só
  pergunta ao abrir; sem isso a pessoa segue vendo até a sessão vencer (20 min).
- **Troca de câmera:** o cliente só troca 30 dias depois de escolher (`DIAS_PARA_TROCAR`), senão
  quem paga 4 veria todas. A equipe libera antes, na ficha do cliente.

## Vídeo

- `lib/video.ts` fala com o MediaMTX (API) e assina o passe. O banco manda: a rotina
  (`lib/rotina.ts`, ligada em `instrumentation.ts`) leva o cadastro para lá a cada minuto e traz
  quem está no ar. `app/api/video/autorizar` responde às perguntas de permissão.
- O endereço ao vivo leva `cookieCheck=1` de propósito: sem isso o MediaMTX redireciona para fora
  de `/aovivo` e usa cookie de terceiro, que o iPhone barra.
- O MediaMTX não aceita Range em `/get`; por isso existe o `video/porteiro.mjs`.
- A versão do MediaMTX é fixa no `docker-compose.yml`. Trocar exige repetir os testes.
- Câmera desativada continua cadastrada no MediaMTX, sem gravar, para a limpeza apagar o que restou.

## Cobrança

- Uma mensalidade por cliente por mês, somando as assinaturas; nasce 10 dias antes de vencer
  (`lib/cobranca.ts`), com boleto se a Cora estiver no Ambiente.
- Suspensão por atraso é calculada na hora (`v_clientes.suspenso`): vencimento + tolerância. Não
  há nada para rodar; pagou, volta.
- Webhook da Cora não tem assinatura: só diz qual boleto conferir. A conta é a mesma do PRODUMAR,
  e chegam avisos de boletos de lá (ignorados).
- Mensalidade cancelada não renasce sozinha; só com "Gerar a próxima agora".

## Convenções

- Sem Supabase, sem `NEXT_PUBLIC_*`. Migrations em `db/migrations/`, aplicadas na partida; nunca
  editar uma já publicada. Toda server action começa com `exigirUsuario(...)`.
- Todo formulário é passo a passo (`components/assistente.tsx`). Dono testa no iPhone.
- Interface, código e commits em português. `npx tsc --noEmit` antes de commitar.
- Email de login sempre em minúsculas.
