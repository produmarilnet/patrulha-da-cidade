"use server";

import { sql } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { camerasVisiveis } from "@/lib/direitos";
import { SEGUNDOS_DO_TRECHO, urlAoVivo, urlGravacao, videoConfigurado } from "@/lib/video";

type Retorno = { url: string } | { erro: string };

const UUID = /^[0-9a-f-]{36}$/i;
const SEM_DIREITO = "Esta câmera não está liberada para você.";

/** Anota quem viu; reabrir a mesma câmera em seguida conta uma vez só. */
async function anotar(usuarioId: string, cameraId: string, tipo: "ao_vivo" | "gravacao", trecho: string | null) {
  await sql`
    insert into acessos_video (usuario_id, camera_id, tipo, trecho_em)
    select ${usuarioId}, ${cameraId}, ${tipo}, ${trecho}
    where not exists (
      select 1 from acessos_video where usuario_id = ${usuarioId} and camera_id = ${cameraId} and tipo = ${tipo}
        and trecho_em is not distinct from ${trecho}::timestamptz and em > now() - interval '30 minutes')`;
}

export async function abrirAoVivo(id: string): Promise<Retorno> {
  const eu = await exigirUsuario();
  if (!UUID.test(String(id))) return { erro: SEM_DIREITO };
  const [camera] = await camerasVisiveis(eu, { id });
  if (!camera) return { erro: SEM_DIREITO };
  if (!videoConfigurado()) return { erro: "O servidor de vídeo ainda não foi ligado." };
  await anotar(eu.id, camera.id, "ao_vivo", null);
  return { url: urlAoVivo(eu.id, camera.codigo) };
}

export async function abrirGravacao(id: string, inicio: string, segundos: number): Promise<Retorno> {
  const eu = await exigirUsuario();
  const quando = new Date(inicio);
  if (!UUID.test(String(id)) || Number.isNaN(quando.getTime()) || !(segundos > 0 && segundos <= SEGUNDOS_DO_TRECHO)) {
    return { erro: "Trecho inválido." };
  }
  const [camera] = await camerasVisiveis(eu, { id });
  if (!camera || camera.dias === 0) return { erro: SEM_DIREITO };
  if (quando.getTime() < Date.now() - (camera.dias * 24 + 1) * 3600_000) {
    return { erro: `A assinatura mostra os últimos ${camera.dias} dias.` };
  }
  if (!videoConfigurado()) return { erro: "O servidor de vídeo ainda não foi ligado." };
  await anotar(eu.id, camera.id, "gravacao", quando.toISOString());
  return { url: urlGravacao(eu.id, camera.codigo, quando.toISOString(), segundos) };
}
