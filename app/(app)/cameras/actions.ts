"use server";

import { randomBytes, randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { idOpcional, lerFormulario, opcional } from "@/lib/campos";
import { erroDeValidacao, type Resultado } from "@/lib/resultado";
import { cifrar } from "@/lib/segredo";
import type { Camera } from "@/lib/types";
import { derrubarAoVivo, tentarSincronizar } from "@/lib/video";

const LETRAS = "abcdefghijkmnpqrstuvwxyz23456789";
const sortear = (n: number) => Array.from({ length: n }, () => LETRAS[randomInt(LETRAS.length)]).join("");

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome da câmera.").max(80),
  local_id: z.string().uuid("Escolha o local."),
  modo: z.enum(["busca", "envio"]),
  rtsp: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^rtsps?:\/\/[^\s/]+/i.test(v), "O endereço precisa começar com rtsp://"),
  dono_cliente_id: idOpcional,
  visibilidade: z.enum(["assinantes", "privada", ""]),
  gravar: z.enum(["sim", "nao"]),
  dias_gravacao: z.coerce.number().int().min(1, "Dias de gravação inválidos.").max(365, "No máximo 365 dias."),
  observacoes: opcional(1000),
});

export async function salvarCamera(id: string | null, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarCameras");
  const lido = lerFormulario(esquema, dados);
  if (!lido.success) return erroDeValidacao(lido.error);
  const { rtsp, ...f } = lido.data;
  const [antes] = id ? await sql<Camera[]>`select * from cameras where id = ${id}` : [];
  if (id && !antes) return { ok: false, erro: "Câmera não encontrada." };
  if (f.modo === "busca" && !rtsp && !antes?.rtsp_cifrado) return { ok: false, erro: "Informe o endereço RTSP da câmera." };

  const linha = {
    ...f,
    gravar: f.gravar === "sim",
    visibilidade: f.dono_cliente_id && f.visibilidade === "privada" ? "privada" : "assinantes",
    // Em branco na edição = mantém o endereço que já estava guardado.
    rtsp_cifrado: rtsp ? cifrar(rtsp) : (antes?.rtsp_cifrado ?? null),
    chave_cifrada: antes?.chave_cifrada ?? (f.modo === "envio" ? cifrar(randomBytes(12).toString("hex")) : null),
  };
  let destino = id;
  if (id) await sql`update cameras set ${sql(linha)} where id = ${id}`;
  else {
    const [nova] = await sql<{ id: string }[]>`
      insert into cameras ${sql({ ...linha, codigo: `cam_${sortear(12)}` })} returning id`;
    destino = nova.id;
  }
  await tentarSincronizar();
  // Virou privada ou mudou de local: quem estava assistindo passa pela conferência de novo.
  if (antes) await derrubarAoVivo([antes.codigo]);
  revalidatePath("/cameras");
  redirect(`/cameras/${destino}`);
}

export async function alternarCamera(id: string): Promise<void> {
  await exigirUsuario("gerenciarCameras");
  const [c] = await sql<{ codigo: string }[]>`
    update cameras set ativa = not ativa, online = false where id = ${id} returning codigo`;
  await tentarSincronizar();
  if (c) await derrubarAoVivo([c.codigo]);
  revalidatePath(`/cameras/${id}`);
}

/** A chave de envio vazou ou a câmera foi trocada: a antiga para de funcionar na próxima conexão. */
export async function trocarChave(id: string): Promise<void> {
  await exigirUsuario("gerenciarCameras");
  await sql`update cameras set chave_cifrada = ${cifrar(randomBytes(12).toString("hex"))} where id = ${id} and modo = 'envio'`;
  revalidatePath(`/cameras/${id}`);
}
