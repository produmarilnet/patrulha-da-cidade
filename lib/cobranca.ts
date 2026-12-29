import { sql } from "./db";
import { cancelarBoleto, consultarBoleto, coraConfigurada, criarBoleto, RecusaDaCora } from "./cora/client";
import type { CoraInvoiceResponse } from "./cora/types";
import type { Mensalidade } from "./types";
import { hoje, mesVizinho, nomeDoMes, somarDias } from "./utils";

/** Com quantos dias de antecedência a mensalidade nasce (e o boleto sai). */
export const DIAS_DE_ANTECEDENCIA = 10;
/** A Cora não emite boleto abaixo disso. */
export const MINIMO_DO_BOLETO = 5;

/**
 * Cria as mensalidades que vencem daqui até `antecedencia` dias. Cada cliente
 * tem uma por mês, somando todas as assinaturas dele que já começaram. Rodar de
 * novo não duplica (índice único por cliente e mês).
 */
export async function gerarMensalidades(opcoes: { clienteId?: string; antecedencia?: number } = {}): Promise<number> {
  const dia = hoje();
  const limite = somarDias(dia, opcoes.antecedencia ?? DIAS_DE_ANTECEDENCIA);
  let criadas = 0;
  for (const mes of [dia.slice(0, 7), mesVizinho(dia.slice(0, 7), 1)]) {
    const novas = await sql`
      insert into mensalidades (cliente_id, competencia, vencimento, valor, itens)
      select c.id, ${`${mes}-01`}::date, v.vencimento, sum(a.valor_mensal),
        jsonb_agg(jsonb_build_object('local', l.nome, 'quantidade', a.quantidade, 'valor', a.valor_mensal) order by l.nome)
      from clientes c
      cross join lateral (select ${`${mes}-01`}::date + (c.dia_vencimento - 1) as vencimento) v
      join assinaturas a on a.cliente_id = c.id and a.ativa and a.inicio <= v.vencimento
      join locais l on l.id = a.local_id
      where c.ativo and v.vencimento between ${dia}::date and ${limite}::date
        ${
          opcoes.clienteId
            ? sql`and c.id = ${opcoes.clienteId}`
            : // mês cancelado à mão não renasce sozinho; só quando alguém pede para gerar
              sql`and not exists (select 1 from mensalidades x where x.cliente_id = c.id and x.competencia = ${`${mes}-01`}::date)`
        }
      group by c.id, v.vencimento
      having sum(a.valor_mensal) > 0
      on conflict (cliente_id, competencia) where situacao <> 'cancelada' do nothing
      returning id`;
    criadas += novas.length;
    if (opcoes.clienteId && criadas) break; // pedido à mão: só a próxima
  }
  return criadas;
}

/** Emite na Cora o boleto (com Pix) de uma mensalidade aberta. Devolve o erro em palavras, ou null. */
export async function emitirBoleto(id: string): Promise<string | null> {
  if (!coraConfigurada()) return "A Cora ainda não foi configurada neste sistema.";
  const [m] = await sql<(Mensalidade & { nome: string; documento: string | null; email: string | null })[]>`
    select m.*, c.nome, c.documento, c.email from mensalidades m join clientes c on c.id = m.cliente_id
    where m.id = ${id} and m.situacao = 'aberta' and m.cora_id is null`;
  if (!m) return "Esta mensalidade não está aberta ou já tem boleto.";

  const falhou = async (erro: string, trocarChave = false) => {
    await sql`update mensalidades set cora_erro = ${erro}
      ${trocarChave ? sql`, cora_chave = gen_random_uuid()` : sql``} where id = ${id}`;
    return erro;
  };
  if (!m.documento) return falhou("Falta o CPF ou CNPJ do cliente.");
  if (m.valor < MINIMO_DO_BOLETO) return falhou("A Cora não emite boleto abaixo de R$ 5,00.");

  const dia = hoje();
  try {
    const boleto = await criarBoleto(
      {
        code: m.id,
        customer: {
          name: m.nome.slice(0, 60),
          ...(m.email ? { email: m.email } : {}),
          document: { identity: m.documento, type: m.documento.length === 11 ? "CPF" : "CNPJ" },
        },
        services: [
          {
            name: "Patrulha da Cidade",
            description: `Assinatura de câmeras - ${nomeDoMes(m.competencia.slice(0, 7))}`,
            amount: Math.round(m.valor * 100),
          },
        ],
        // Já vencida: a Cora só aceita de hoje em diante. O atraso no sistema não muda.
        payment_terms: { due_date: m.vencimento < dia ? dia : m.vencimento },
        payment_forms: ["BANK_SLIP", "PIX"],
      },
      m.cora_chave,
    );
    await sql`
      update mensalidades set cora_id = ${boleto.id}, cora_situacao = ${boleto.status}, cora_erro = null,
        linha_digitavel = ${boleto.payment_options?.bank_slip?.digitable ?? null},
        boleto_url = ${boleto.payment_options?.bank_slip?.url ?? null}, pix = ${boleto.pix?.emv ?? null}
      where id = ${id}`;
    return null;
  } catch (e) {
    console.error("[cora] boleto recusado", id, (e as Error).message);
    // Recusado por dado errado: corrigido o cadastro, o próximo pedido é outro (chave nova).
    return falhou(`O boleto não saiu. ${(e as Error).message}`, e instanceof RecusaDaCora);
  }
}

/** Aplica o que a Cora respondeu sobre um boleto. */
async function aplicar(id: string, b: CoraInvoiceResponse): Promise<void> {
  if (b.status === "PAID") {
    const quando = b.payments?.[0]?.finalized_at?.slice(0, 10) ?? b.occurrence_date?.slice(0, 10) ?? hoje();
    await sql`
      update mensalidades set situacao = 'paga', cora_situacao = 'PAID', paga_em = ${quando},
        valor_pago = ${(b.total_paid || b.total_amount) / 100},
        forma = ${b.payments?.[0]?.method === "PIX" ? "Pix (Cora)" : "Boleto (Cora)"}
      where id = ${id} and situacao = 'aberta'`;
  } else if (b.status === "CANCELLED") {
    // Boleto cancelado lá não perdoa a dívida: a mensalidade segue aberta, pronta para outro boleto.
    await sql`
      update mensalidades set cora_id = null, cora_situacao = null, linha_digitavel = null, boleto_url = null,
        pix = null, cora_chave = gen_random_uuid(), cora_erro = 'O boleto foi cancelado na Cora.'
      where id = ${id} and situacao = 'aberta'`;
  } else {
    await sql`update mensalidades set cora_situacao = ${b.status} where id = ${id}`;
  }
}

/** Pergunta à Cora e dá baixa se pagou. `false` = boleto não é daqui. */
export async function conferirBoleto(coraId: string): Promise<boolean> {
  const [m] = await sql<{ id: string }[]>`select id from mensalidades where cora_id = ${coraId}`;
  if (!m) return false;
  await aplicar(m.id, await consultarBoleto(coraId));
  return true;
}

/** Cancela o boleto na Cora. Devolve o erro, ou null. Se já foi pago, dá baixa e avisa. */
export async function cancelarBoletoDaMensalidade(m: Pick<Mensalidade, "id" | "cora_id">): Promise<string | null> {
  if (!m.cora_id) return null;
  try {
    const b = await consultarBoleto(m.cora_id);
    if (b.status === "PAID") {
      await aplicar(m.id, b);
      return "Este boleto já foi pago na Cora. A baixa foi dada agora.";
    }
    if (b.status !== "CANCELLED") await cancelarBoleto(m.cora_id);
    return null;
  } catch (e) {
    console.error("[cora] cancelamento", m.id, (e as Error).message);
    return "Não consegui cancelar o boleto na Cora. Nada foi mudado; tente de novo.";
  }
}

/** O dia a dia da cobrança, sem ninguém clicar. Um boleto por vez, para a Cora não recusar por pressa. */
export async function rotinaDaCobranca(): Promise<void> {
  const criadas = await gerarMensalidades();
  if (criadas) console.log(`[cobrança] ${criadas} mensalidades geradas`);
  if (!coraConfigurada()) return;

  // Sem erro anterior: o que a Cora recusou espera alguém corrigir e clicar.
  const semBoleto = await sql<{ id: string }[]>`
    select id from mensalidades where situacao = 'aberta' and cora_id is null and cora_erro is null
      and vencimento >= ${hoje()} order by vencimento limit 100`;
  for (const { id } of semBoleto) await emitirBoleto(id);

  // Rede de segurança do aviso (webhook): confere os que já deviam ter sido pagos.
  const abertos = await sql<{ cora_id: string }[]>`
    select cora_id from mensalidades where situacao = 'aberta' and cora_id is not null
      and vencimento <= ${somarDias(hoje(), 1)} order by vencimento desc limit 100`;
  for (const { cora_id } of abertos) {
    try {
      await conferirBoleto(cora_id);
    } catch (e) {
      console.error("[cobrança] conferência", cora_id, (e as Error).message);
    }
  }
}
