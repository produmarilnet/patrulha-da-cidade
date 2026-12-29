import Link from "next/link";
import { Plus } from "lucide-react";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Cliente } from "@/lib/types";
import { cameras, cn, formatarDinheiro } from "@/lib/utils";
import { Voltar } from "@/components/navegar";
import { Cartao, classeBotao, Etiqueta, Titulo } from "@/components/ui";

export default async function ClientesPage() {
  await exigirUsuario("gerenciarClientes");
  const clientes = await sql<Cliente[]>`select * from v_clientes order by ativo desc, nome`;
  return (
    <>
      <Voltar href="/">Painel</Voltar>
      <Titulo
        acao={
          <Link href="/clientes/novo" className={classeBotao()}>
            <Plus className="h-4 w-4" />
            Novo cliente
          </Link>
        }
      >
        Clientes
      </Titulo>
      <Cartao className="p-0">
        {clientes.length === 0 && <p className="p-4 text-sm text-stone-500">Nenhum cliente cadastrado.</p>}
        <ul className="divide-y divide-stone-100">
          {clientes.map((c) => (
            <li key={c.id}>
              <Link href={`/clientes/${c.id}`} className={cn("flex flex-wrap items-center gap-2 px-4 py-3 hover:bg-stone-50", !c.ativo && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{c.nome}</div>
                  <div className="text-xs text-stone-500">
                    {c.assinaturas ? `${cameras(c.quantidade)} · ${formatarDinheiro(c.valor_mensal)} por mês` : "Sem assinatura"}
                  </div>
                </div>
                <SituacaoDoCliente c={c} />
              </Link>
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}

function SituacaoDoCliente({ c }: { c: Cliente }) {
  if (!c.ativo) return <Etiqueta cor="cinza">Desativado</Etiqueta>;
  if (c.suspenso) return <Etiqueta cor="vermelho">Suspenso</Etiqueta>;
  if (c.vencida_desde) return <Etiqueta cor="amarelo">Atrasado</Etiqueta>;
  return c.assinaturas ? <Etiqueta cor="verde">Em dia</Etiqueta> : null;
}
