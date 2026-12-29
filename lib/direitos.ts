import { sql } from "./db";
import { pode } from "./permissoes";
import type { Papel } from "./types";

export type CameraVisivel = {
  id: string;
  codigo: string;
  nome: string;
  local: string;
  online: boolean;
  gravar: boolean;
  /** Quantos dias para trás esta pessoa pode ver (0 = só ao vivo). */
  dias: number;
};

type Quem = { papel: Papel; cliente_id: string | null };

/** As câmeras que a pessoa pode ver agora. Toda tela e todo vídeo passam por aqui. */
export async function camerasVisiveis(quem: Quem, filtro: { id?: string; codigo?: string } = {}): Promise<CameraVisivel[]> {
  const so = sql`
    ${filtro.id ? sql`and c.id = ${filtro.id}` : sql``}
    ${filtro.codigo ? sql`and c.codigo = ${filtro.codigo}` : sql``}`;
  if (pode(quem.papel, "verTodasCameras")) {
    return sql<CameraVisivel[]>`
      select c.id, c.codigo, c.nome, l.nome as local, c.online, c.gravar, c.dias_gravacao as dias
      from cameras c join locais l on l.id = c.local_id
      where c.ativa ${so} order by l.nome, c.nome`;
  }
  if (quem.papel !== "cliente" || !quem.cliente_id) return [];
  return sql<CameraVisivel[]>`
    select c.id, c.codigo, c.nome, l.nome as local, c.online, c.gravar,
      least(c.dias_gravacao, d.dias_gravacao) as dias
    from v_direitos d join cameras c on c.id = d.camera_id join locais l on l.id = c.local_id
    where d.cliente_id = ${quem.cliente_id} ${so} order by l.nome, c.nome`;
}

/** O servidor de vídeo pergunta: este usuário pode ver esta câmera (neste momento da gravação)? */
export async function podeAssistir(usuarioId: string, codigo: string, inicioGravacao?: Date): Promise<boolean> {
  const [quem] = await sql<Quem[]>`select papel, cliente_id from usuarios where id = ${usuarioId} and ativo`;
  if (!quem) return false;
  const [camera] = await camerasVisiveis(quem, { codigo });
  if (!camera) return false;
  if (!inicioGravacao) return true;
  // uma hora de folga: o trecho começa um pouco antes de a pessoa apertar o play
  return camera.dias > 0 && inicioGravacao.getTime() >= Date.now() - (camera.dias * 24 + 1) * 3600_000;
}
