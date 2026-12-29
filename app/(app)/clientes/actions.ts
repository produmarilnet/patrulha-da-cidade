"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cortarAoVivoDoCliente, escolherCamera, liberarCamera } from "@/lib/assinaturas";
import { exigirUsuario, gerarHashDeSenha } from "@/lib/auth";
import { data, dinheiro, lerFormulario, opcional } from "@/lib/campos";
import { sql } from "@/lib/db";
import { erroDeValidacao, type Resultado } from "@/lib/resultado";
import { NOME_PAPEL } from "@/lib/types";
import { documentoValido } from "@/lib/utils";

const esquemaCliente = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(120).transform((v) => v.toUpperCase()),
  documento: z
    .string()
    .transform((v) => v.replace(/\D/g, "") || null)
    .refine((v) => v === null || documentoValido(v), "O CPF ou CNPJ não confere."),
  telefone: opcional(20),
  email: z.string().trim().toLowerCase().transform((v) => v || null).pipe(z.string().email("Email inválido.").nullable()),
  endereco: opcional(200),
  dia_vencimento: z.coerce.number().int().min(1, "O dia do vencimento vai de 1 a 28.").max(28, "O dia do vencimento vai de 1 a 28."),
  dias_tolerancia: z.coerce.number().int().min(0).max(60, "Tolerância de no máximo 60 dias."),
  observacoes: opcional(1000),
});

export async function salvarCliente(id: string | null, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarClientes");
  const lido = lerFormulario(esquemaCliente, dados);
  if (!lido.success) return erroDeValidacao(lido.error);
  let destino = id;
  try {
    if (id) {
      await sql`update clientes set ${sql(lido.data)} where id = ${id}`;
      // Cadastro corrigido: o boleto que a Cora recusou volta para a fila da rotina.
      await sql`update mensalidades set cora_erro = null where cliente_id = ${id} and situacao = 'aberta' and cora_id is null`;
    } else destino = (await sql<{ id: string }[]>`insert into clientes ${sql(lido.data)} returning id`)[0].id;
  } catch (e) {
    if (String(e).includes("clientes_documento_uq")) return { ok: false, erro: "Já existe um cliente com esse CPF ou CNPJ." };
    throw e;
  }
  revalidatePath("/clientes");
  redirect(`/clientes/${destino}`);
}

export async function alternarBloqueio(id: string): Promise<void> {
  await exigirUsuario("gerenciarClientes");
  await sql`update clientes set bloqueado = not bloqueado where id = ${id}`;
  await cortarAoVivoDoCliente(id);
  revalidatePath(`/clientes/${id}`);
}

export async function alternarCliente(id: string): Promise<void> {
  await exigirUsuario("gerenciarClientes");
  await sql`update clientes set ativo = not ativo where id = ${id}`;
  await cortarAoVivoDoCliente(id);
  revalidatePath(`/clientes/${id}`);
}

// ── Assinatura ─────────────────────────────────────────────────────────────

const esquemaAssinatura = z.object({
  local_id: z.string().uuid("Escolha o local."),
  quantidade: z.coerce.number().int().min(1, "Informe quantas câmeras.").max(500),
  valor_mensal: dinheiro("Valor inválido."),
  dias_gravacao: z.coerce.number().int().min(0).max(365, "No máximo 365 dias."),
  inicio: data("Informe a data de início."),
});

export async function salvarAssinatura(clienteId: string, id: string | null, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarClientes");
  const lido = lerFormulario(esquemaAssinatura, dados);
  if (!lido.success) return erroDeValidacao(lido.error);
  const a = lido.data;
  try {
    if (id) {
      await sql.begin(async (tx) => {
        await tx`select 1 from assinaturas where id = ${id} for update`;
        await tx`update assinaturas set ${tx(a)} where id = ${id} and cliente_id = ${clienteId}`;
        // Mudou de local: as escolhas antigas não valem mais. Diminuiu: saem as últimas escolhidas.
        await tx`
          delete from assinatura_cameras ac using cameras cam
          where ac.assinatura_id = ${id} and cam.id = ac.camera_id and cam.local_id <> ${a.local_id}`;
        await tx`
          delete from assinatura_cameras where assinatura_id = ${id} and camera_id not in (
            select camera_id from assinatura_cameras where assinatura_id = ${id}
            order by escolhida_em, camera_id limit ${a.quantidade})`;
      });
    } else {
      await sql`insert into assinaturas ${sql({ ...a, cliente_id: clienteId })}`;
    }
  } catch (e) {
    if (String(e).includes("assinaturas_uma_por_local")) {
      return { ok: false, erro: "Este cliente já tem assinatura ativa nesse local. Altere a quantidade dela." };
    }
    throw e;
  }
  if (id) await cortarAoVivoDoCliente(clienteId);
  redirect(`/clientes/${clienteId}`);
}

export async function encerrarAssinatura(clienteId: string, id: string): Promise<void> {
  await exigirUsuario("gerenciarClientes");
  await sql`update assinaturas set ativa = false where id = ${id} and cliente_id = ${clienteId}`;
  await cortarAoVivoDoCliente(clienteId);
  revalidatePath(`/clientes/${clienteId}`);
}

/** A equipe também pode escolher pelo cliente, e liberar uma vaga antes do prazo de troca. */
export async function mexerNaCamera(clienteId: string, assinaturaId: string, cameraId: string, escolher: boolean, _: Resultado): Promise<Resultado> {
  await exigirUsuario("gerenciarClientes");
  const erro = escolher ? await escolherCamera(assinaturaId, cameraId) : await liberarCamera(assinaturaId, cameraId);
  revalidatePath(`/clientes/${clienteId}`);
  return erro ? { ok: false, erro } : { ok: true };
}

// ── Acesso do cliente ──────────────────────────────────────────────────────
// Quem cuida de clientes não é necessariamente admin: tudo aqui só alcança
// usuário com papel 'cliente'.

const senha = z.string().min(6, "A senha precisa ter pelo menos 6 caracteres.");

export async function criarAcesso(clienteId: string, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarClientes");
  const lido = z
    .object({
      nome: z.string().trim().min(2, "Informe o nome."),
      email: z.string().trim().toLowerCase().email("Email inválido."),
      senha,
    })
    .safeParse(Object.fromEntries(dados));
  if (!lido.success) return erroDeValidacao(lido.error);
  const u = lido.data;
  const criado = await sql`
    insert into usuarios (nome, email, senha_hash, papel, cliente_id)
    values (${u.nome}, ${u.email}, ${await gerarHashDeSenha(u.senha)}, 'cliente', ${clienteId})
    on conflict (email) do nothing returning id`;
  if (!criado.length) return { ok: false, erro: "Já existe um acesso com esse email." };
  revalidatePath(`/clientes/${clienteId}`);
  return { ok: true, mensagem: "Acesso criado.", acesso: { nome: u.nome, email: u.email, senha: u.senha, papel: NOME_PAPEL.cliente } };
}

export async function trocarSenhaDoCliente(usuarioId: string, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("gerenciarClientes");
  const lido = senha.safeParse(dados.get("senha"));
  if (!lido.success) return erroDeValidacao(lido.error);
  const [u] = await sql<{ nome: string; email: string }[]>`
    update usuarios set senha_hash = ${await gerarHashDeSenha(lido.data)}
    where id = ${usuarioId} and papel = 'cliente' returning nome, email`;
  if (!u) return { ok: false, erro: "Acesso não encontrado." };
  await sql`delete from sessoes where usuario_id = ${usuarioId}`;
  await sql`delete from tentativas_login where email = ${u.email}`;
  return { ok: true, mensagem: "Senha trocada.", acesso: { ...u, senha: lido.data, papel: NOME_PAPEL.cliente } };
}

export async function alternarAcesso(clienteId: string, usuarioId: string): Promise<void> {
  await exigirUsuario("gerenciarClientes");
  const [u] = await sql<{ ativo: boolean }[]>`
    update usuarios set ativo = not ativo where id = ${usuarioId} and papel = 'cliente' and cliente_id = ${clienteId} returning ativo`;
  if (u && !u.ativo) {
    await sql`delete from sessoes where usuario_id = ${usuarioId}`;
    await cortarAoVivoDoCliente(clienteId);
  }
  revalidatePath(`/clientes/${clienteId}`);
}
