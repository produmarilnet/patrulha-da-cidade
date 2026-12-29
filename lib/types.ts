export const PAPEIS_EQUIPE = ["admin", "financeiro", "tecnico", "monitor"] as const;
export const PAPEIS = [...PAPEIS_EQUIPE, "cliente"] as const;
export type Papel = (typeof PAPEIS)[number];

export const NOME_PAPEL: Record<Papel, string> = {
  admin: "Administrador",
  financeiro: "Financeiro",
  tecnico: "Técnico",
  monitor: "Monitoramento",
  cliente: "Cliente",
};

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  cliente_id: string | null;
};

export type Local = { id: string; nome: string; cidade: string | null; preco_camera: number; ativo: boolean };

export type Camera = {
  id: string;
  codigo: string;
  nome: string;
  local_id: string;
  modo: "busca" | "envio";
  rtsp_cifrado: string | null;
  chave_cifrada: string | null;
  dono_cliente_id: string | null;
  visibilidade: "assinantes" | "privada";
  gravar: boolean;
  dias_gravacao: number;
  ativa: boolean;
  online: boolean;
  online_mudou_em: Date | null;
  observacoes: string | null;
};

/** Linha da view v_clientes. */
export type Cliente = {
  id: string;
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  dia_vencimento: number;
  dias_tolerancia: number;
  bloqueado: boolean;
  ativo: boolean;
  observacoes: string | null;
  assinaturas: number;
  quantidade: number;
  valor_mensal: number;
  vencida_desde: string | null;
  suspenso_por_atraso: boolean;
  suspenso: boolean;
};

export type Assinatura = {
  id: string;
  cliente_id: string;
  local_id: string;
  quantidade: number;
  valor_mensal: number;
  dias_gravacao: number;
  inicio: string;
  ativa: boolean;
};

export type Mensalidade = {
  id: string;
  cliente_id: string;
  competencia: string;
  vencimento: string;
  valor: number;
  itens: { local: string; quantidade: number; valor: number }[];
  situacao: "aberta" | "paga" | "cancelada";
  paga_em: string | null;
  valor_pago: number | null;
  forma: string | null;
  cora_chave: string;
  cora_id: string | null;
  cora_situacao: string | null;
  linha_digitavel: string | null;
  boleto_url: string | null;
  pix: string | null;
  cora_erro: string | null;
};
