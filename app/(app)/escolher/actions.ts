"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario } from "@/lib/auth";
import { escolherCamera, liberarCamera } from "@/lib/assinaturas";
import { sql } from "@/lib/db";
import type { Resultado } from "@/lib/resultado";

/** Um toque do cliente: ocupa a vaga ou libera (se o prazo de troca já passou). */
export async function alternarEscolha(assinaturaId: string, cameraId: string, escolher: boolean, _: Resultado): Promise<Resultado> {
  const eu = await exigirUsuario();
  if (!eu.cliente_id) return { ok: false, erro: "Só o cliente escolhe por aqui." };
  const [c] = await sql<{ suspenso: boolean }[]>`select suspenso from v_clientes where id = ${eu.cliente_id}`;
  if (!c || c.suspenso) return { ok: false, erro: "Seu acesso está suspenso." };
  const erro = escolher
    ? await escolherCamera(assinaturaId, cameraId, eu.cliente_id)
    : await liberarCamera(assinaturaId, cameraId, eu.cliente_id);
  revalidatePath("/escolher");
  return erro ? { ok: false, erro } : { ok: true };
}
