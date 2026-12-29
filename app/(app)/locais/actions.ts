"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { dinheiro, lerFormulario, opcional } from "@/lib/campos";
import { erroDeValidacao, type Resultado } from "@/lib/resultado";

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do local.").max(80),
  cidade: opcional(80),
  preco_camera: dinheiro("Preço inválido."),
});

export async function salvarLocal(id: string | null, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarCameras");
  const lido = lerFormulario(esquema, dados);
  if (!lido.success) return erroDeValidacao(lido.error);
  const l = lido.data;
  try {
    if (id) await sql`update locais set ${sql(l)} where id = ${id}`;
    else await sql`insert into locais ${sql(l)}`;
  } catch (e) {
    if (String(e).includes("locais_nome_uq")) return { ok: false, erro: "Já existe um local com esse nome nessa cidade." };
    throw e;
  }
  revalidatePath("/locais");
  if (id) redirect("/locais");
  return { ok: true, mensagem: `${l.nome} cadastrado.` };
}

export async function alternarLocal(id: string): Promise<void> {
  await exigirUsuario("gerenciarCameras");
  await sql`update locais set ativo = not ativo where id = ${id}`;
  revalidatePath("/locais");
}
