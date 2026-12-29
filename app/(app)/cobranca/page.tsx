import { exigirUsuario } from "@/lib/auth";
import { DIAS_DE_ANTECEDENCIA } from "@/lib/cobranca";
import { coraConfigurada } from "@/lib/cora/client";
import { sql } from "@/lib/db";
import type { Mensalidade } from "@/lib/types";
import { formatarDinheiro, hoje } from "@/lib/utils";
import { LinhaMensalidade } from "@/components/mensalidade";
import { mesDaUrl, NavegarMes, Voltar } from "@/components/navegar";
import { Aviso, Cartao, Titulo } from "@/components/ui";
import { AcoesMensalidade } from "./acoes-mensalidade";

type Linha = Mensalidade & { nome: string };

export default async function CobrancaPage({ searchParams }: { searchParams: { mes?: string } }) {
  await exigirUsuario("cobrar");
  const cora = coraConfigurada();
  const mes = mesDaUrl(searchParams.mes, hoje());
  const [atrasadas, doMes] = await Promise.all([
    sql<Linha[]>`
      select m.*, c.nome from mensalidades m join clientes c on c.id = m.cliente_id
      where m.situacao = 'aberta' and m.vencimento < ${hoje()} and m.competencia < ${`${mes}-01`} order by m.vencimento, c.nome`,
    sql<Linha[]>`
      select m.*, c.nome from mensalidades m join clientes c on c.id = m.cliente_id
      where m.competencia = ${`${mes}-01`} order by m.situacao = 'cancelada', m.situacao = 'paga', m.vencimento, c.nome`,
  ]);
  const soma = (s: string) => doMes.filter((m) => m.situacao === s).reduce((t, m) => t + (s === "paga" ? (m.valor_pago ?? m.valor) : m.valor), 0);

  const lista = (ms: Linha[]) => (
    <ul className="divide-y divide-stone-100">
      {ms.map((m) => (
        <LinhaMensalidade key={m.id} m={m} cliente={{ id: m.cliente_id, nome: m.nome }}>
          <AcoesMensalidade m={m} cora={cora} />
        </LinhaMensalidade>
      ))}
    </ul>
  );

  return (
    <>
      <Voltar href="/">Painel</Voltar>
      <Titulo acao={<NavegarMes mes={mes} caminho="/cobranca" />}>Cobrança</Titulo>
      {!cora && (
        <div className="mb-4">
          <Aviso>A Cora ainda não foi ligada neste sistema: as mensalidades saem sem boleto, com baixa manual.</Aviso>
        </div>
      )}
      <p className="mb-4 text-sm text-stone-600">
        A mensalidade de cada cliente nasce sozinha {DIAS_DE_ANTECEDENCIA} dias antes do vencimento.
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Cartao>
          <div className="text-xs text-stone-500">Recebido no mês</div>
          <div className="text-lg font-semibold text-green-700">{formatarDinheiro(soma("paga"))}</div>
        </Cartao>
        <Cartao>
          <div className="text-xs text-stone-500">Em aberto no mês</div>
          <div className="text-lg font-semibold">{formatarDinheiro(soma("aberta"))}</div>
        </Cartao>
      </div>
      {atrasadas.length > 0 && (
        <Cartao className="mb-4 border-red-200 p-0">
          <h2 className="px-4 pt-3 font-semibold text-red-700">Atrasadas de meses anteriores</h2>
          {lista(atrasadas)}
        </Cartao>
      )}
      <Cartao className="p-0">{doMes.length ? lista(doMes) : <p className="p-4 text-sm text-stone-500">Nenhuma mensalidade neste mês.</p>}</Cartao>
    </>
  );
}
