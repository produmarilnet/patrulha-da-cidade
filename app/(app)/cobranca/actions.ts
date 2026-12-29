"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirUsuario } from "@/lib/auth";
import { data, dinheiroPositivo, lerFormulario } from "@/lib/campos";
import { cancelarBoletoDaMensalidade, conferirBoleto, emitirBoleto, gerarMensalidades } from "@/lib/cobranca";
import { coraConfigurada } from "@/lib/cora/client";
import { sql } from "@/lib/db";
import { erroDeValidacao, type Resultado } from "@/lib/resultado";
import type { Mensalidade } from "@/lib/types";
import { hoje } from "@/lib/utils";

function atualizar() {
  revalidatePath("/cobranca");
  revalidatePath("/clientes", "layout");
}

/** Gera a próxima mensalidade de um cliente sem esperar a rotina (e o boleto, se a Cora estiver ligada). */
export async function gerarAgora(clienteId: string, _: Resultado): Promise<Resultado> {
  await exigirUsuario("cobrar");
  const n = await gerarMensalidades({ clienteId, antecedencia: 31 });
  if (!n) return { ok: false, erro: "Nada a gerar: a próxima mensalidade já existe ou não há assinatura ativa com valor." };
  let aviso = "";
  if (coraConfigurada()) {
    const novas = await sql<{ id: string }[]>`
      select id from mensalidades where cliente_id = ${clienteId} and situacao = 'aberta' and cora_id is null and vencimento >= ${hoje()}`;
    for (const { id } of novas) aviso = (await emitirBoleto(id)) ?? aviso;
  }
  atualizar();
  return aviso ? { ok: false, erro: `Mensalidade gerada, mas: ${aviso}` } : { ok: true, mensagem: "Mensalidade gerada." };
}

export async function emitirAgora(id: string, _: Resultado): Promise<Resultado> {
  await exigirUsuario("cobrar");
  const erro = await emitirBoleto(id);
  atualizar();
  return erro ? { ok: false, erro } : { ok: true, mensagem: "Boleto emitido." };
}

export async function conferirAgora(id: string, _: Resultado): Promise<Resultado> {
  await exigirUsuario("cobrar");
  const [m] = await sql<{ cora_id: string | null }[]>`select cora_id from mensalidades where id = ${id}`;
  if (!m?.cora_id) return { ok: false, erro: "Esta mensalidade não tem boleto." };
  try {
    await conferirBoleto(m.cora_id);
  } catch {
    return { ok: false, erro: "A Cora não respondeu. Tente de novo." };
  }
  const [depois] = await sql<{ situacao: string }[]>`select situacao from mensalidades where id = ${id}`;
  atualizar();
  return { ok: true, mensagem: depois.situacao === "paga" ? "Pagamento confirmado." : "Ainda não consta pagamento na Cora." };
}

export async function darBaixa(id: string, _: Resultado, dados: FormData): Promise<Resultado> {
  await exigirUsuario("cobrar");
  const lido = lerFormulario(
    z.object({
      forma: z.enum(["Pix", "Dinheiro", "Cartão", "Transferência"]),
      paga_em: data("Informe a data.").refine((d) => d <= hoje(), "A data não pode ser no futuro."),
      valor_pago: dinheiroPositivo("Informe o valor recebido."),
    }),
    dados,
  );
  if (!lido.success) return erroDeValidacao(lido.error);
  const [m] = await sql<Mensalidade[]>`select * from mensalidades where id = ${id} and situacao = 'aberta'`;
  if (!m) return { ok: false, erro: "Esta mensalidade não está aberta." };
  // Recebeu por fora: o boleto sai do ar, para ninguém pagar duas vezes.
  const erro = await cancelarBoletoDaMensalidade(m);
  if (erro) {
    atualizar();
    return { ok: false, erro };
  }
  await sql`
    update mensalidades set situacao = 'paga', ${sql(lido.data)}, cora_situacao = ${m.cora_id ? "CANCELLED" : null}
    where id = ${id} and situacao = 'aberta'`;
  atualizar();
  return { ok: true, mensagem: "Baixa dada." };
}

export async function cancelarMensalidade(id: string, _: Resultado): Promise<Resultado> {
  await exigirUsuario("cobrar");
  const [m] = await sql<Mensalidade[]>`select * from mensalidades where id = ${id} and situacao = 'aberta'`;
  if (!m) return { ok: false, erro: "Esta mensalidade não está aberta." };
  const erro = await cancelarBoletoDaMensalidade(m);
  if (erro) {
    atualizar();
    return { ok: false, erro };
  }
  await sql`update mensalidades set situacao = 'cancelada' where id = ${id} and situacao = 'aberta'`;
  atualizar();
  return { ok: true };
}
