import type { Papel } from "./types";

// Quem pode o quê na equipe. O cliente não aparece aqui: o que ele vê sai da
// view v_direitos (assinatura em dia + câmera escolhida).
export const PODE = {
  gerenciarUsuarios: ["admin"],
  gerenciarCameras: ["admin", "tecnico"],
  /** Assistir qualquer câmera, inclusive a privada de cliente. */
  verTodasCameras: ["admin", "tecnico", "monitor"],
  gerenciarClientes: ["admin", "financeiro"],
  cobrar: ["admin", "financeiro"],
} satisfies Record<string, readonly Papel[]>;

export type Permissao = keyof typeof PODE;

export function pode(papel: Papel, permissao: Permissao): boolean {
  return (PODE[permissao] as readonly Papel[]).includes(papel);
}
