import { sql } from "./db";
import { cameras } from "./utils";
import { derrubarAoVivo } from "./video";

/**
 * O cliente escolhe as câmeras dele, mas só troca uma depois deste prazo. Sem
 * isso, quem paga 4 câmeras veria todas do local, trocando a cada minuto.
 * A nossa equipe pode liberar a vaga antes, pela ficha do cliente.
 */
export const DIAS_PARA_TROCAR = 30;

export type CameraDaAssinatura = { id: string; nome: string; online: boolean; escolhida_em: Date | null; disponivel: boolean };

/** As câmeras que esta assinatura oferece (e as escolhidas que saíram da oferta). */
export async function camerasDaAssinatura(assinaturaId: string): Promise<CameraDaAssinatura[]> {
  return sql<CameraDaAssinatura[]>`
    select cam.id, cam.nome, cam.online, ac.escolhida_em,
      (cam.ativa and cam.local_id = a.local_id and (cam.visibilidade = 'assinantes' or cam.dono_cliente_id = a.cliente_id)) as disponivel
    from assinaturas a
    join cameras cam on true
    left join assinatura_cameras ac on ac.assinatura_id = a.id and ac.camera_id = cam.id
    where a.id = ${assinaturaId}
      and (ac.camera_id is not null or (cam.ativa and cam.local_id = a.local_id
        and (cam.visibilidade = 'assinantes' or cam.dono_cliente_id = a.cliente_id)))
    order by ac.escolhida_em is null, cam.nome`;
}

/** Ocupa uma vaga da assinatura. `clienteId` prende à assinatura da própria pessoa. */
export async function escolherCamera(assinaturaId: string, cameraId: string, clienteId?: string): Promise<string | null> {
  return sql.begin(async (tx) => {
    // Trava a assinatura: dois toques ao mesmo tempo não passam da quantidade.
    const [a] = await tx<{ quantidade: number; local_id: string; cliente_id: string }[]>`
      select a.quantidade, a.local_id, a.cliente_id from assinaturas a
      where a.id = ${assinaturaId} and a.ativa ${clienteId ? tx`and a.cliente_id = ${clienteId}` : tx``} for update`;
    if (!a) return "Assinatura não encontrada.";
    const [{ usadas }] = await tx<{ usadas: number }[]>`
      select count(*)::int as usadas from assinatura_cameras where assinatura_id = ${assinaturaId} and camera_id <> ${cameraId}`;
    if (usadas >= a.quantidade) return `A assinatura é de ${cameras(a.quantidade)}, e não há vaga livre.`;
    const novas = await tx`
      insert into assinatura_cameras (assinatura_id, camera_id)
      select ${assinaturaId}, id from cameras
      where id = ${cameraId} and ativa and local_id = ${a.local_id}
        and (visibilidade = 'assinantes' or dono_cliente_id = ${a.cliente_id})
      on conflict do nothing returning camera_id`;
    return novas.length ? null : "Essa câmera não está disponível.";
  });
}

/** Libera a vaga. `clienteId` = pedido do próprio cliente: aí vale o prazo de troca. */
export async function liberarCamera(assinaturaId: string, cameraId: string, clienteId?: string): Promise<string | null> {
  const [c] = await sql<{ codigo: string }[]>`
    delete from assinatura_cameras ac using assinaturas a, cameras cam
    where ac.assinatura_id = ${assinaturaId} and ac.camera_id = ${cameraId} and a.id = ac.assinatura_id and cam.id = ac.camera_id
      ${
        clienteId
          ? sql`and a.cliente_id = ${clienteId} and (
              ac.escolhida_em < now() - make_interval(days => ${DIAS_PARA_TROCAR})
              or not cam.ativa or cam.local_id <> a.local_id
              or (cam.visibilidade = 'privada' and cam.dono_cliente_id is distinct from a.cliente_id))`
          : sql``
      }
    returning cam.codigo`;
  if (!c) return `Uma câmera só pode ser trocada ${DIAS_PARA_TROCAR} dias depois de escolhida.`;
  await derrubarAoVivo([c.codigo]);
  return null;
}

/** Os códigos das câmeras de um cliente, para cortar quem está assistindo quando o acesso muda. */
export async function cortarAoVivoDoCliente(clienteId: string): Promise<void> {
  const cs = await sql<{ codigo: string }[]>`
    select distinct cam.codigo from assinatura_cameras ac join assinaturas a on a.id = ac.assinatura_id
    join cameras cam on cam.id = ac.camera_id where a.cliente_id = ${clienteId}`;
  if (cs.length) await derrubarAoVivo(cs.map((c) => c.codigo));
}
