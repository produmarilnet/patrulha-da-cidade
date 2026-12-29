import Link from "next/link";
import { History } from "lucide-react";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import { camerasVisiveis } from "@/lib/direitos";
import { cn, formatarData } from "@/lib/utils";
import type { Cliente } from "@/lib/types";
import { AoVivo } from "@/components/ao-vivo";
import { Aviso, Cartao, classeBotao, Titulo } from "@/components/ui";

export default async function AoVivoPage({ searchParams }: { searchParams: { local?: string } }) {
  const eu = await exigirUsuario();
  const todas = await camerasVisiveis(eu);
  const locais = [...new Set(todas.map((c) => c.local))];
  const cameras = searchParams.local ? todas.filter((c) => c.local === searchParams.local) : todas;
  const [cliente] = eu.cliente_id ? await sql<Cliente[]>`select * from v_clientes where id = ${eu.cliente_id}` : [];

  return (
    <>
      <Titulo>{cliente ? "Minhas câmeras" : "Ao vivo"}</Titulo>

      {cliente?.suspenso && (
        <Cartao className="mb-4 flex flex-col items-start gap-3">
          <Aviso>
            {cliente.suspenso_por_atraso
              ? `Seu acesso está suspenso: há mensalidade vencida desde ${formatarData(cliente.vencida_desde)}. Ele volta assim que o pagamento for confirmado.`
              : "Seu acesso às câmeras está suspenso. Fale com a nossa equipe."}
          </Aviso>
          {cliente.suspenso_por_atraso && (
            <Link href="/faturas" className={classeBotao()}>
              Ver mensalidades
            </Link>
          )}
        </Cartao>
      )}

      {locais.length > 1 && (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar por local">
          {["", ...locais].map((l) => (
            <Link
              key={l}
              href={l ? `/ao-vivo?local=${encodeURIComponent(l)}` : "/ao-vivo"}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                (searchParams.local ?? "") === l ? "border-marca-600 bg-marca-600 text-white" : "border-stone-300 bg-white hover:bg-stone-50",
              )}
            >
              {l || "Todos"}
            </Link>
          ))}
        </nav>
      )}

      {cameras.length === 0 && !cliente?.suspenso && (
        <Cartao className="flex flex-col items-start gap-3 text-sm text-stone-600">
          {cliente
            ? cliente.quantidade > 0
              ? "Você ainda não escolheu as câmeras da sua assinatura."
              : "Você ainda não tem uma assinatura ativa. Fale com a nossa equipe."
            : "Nenhuma câmera ativa ainda."}
          {cliente && cliente.quantidade > 0 && (
            <Link href="/escolher" className={classeBotao()}>
              Escolher câmeras
            </Link>
          )}
        </Cartao>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cameras.map((c) => (
          <Cartao key={c.id} className="p-2">
            <AoVivo id={c.id} nome={c.nome} online={c.online} />
            <div className="flex items-center justify-between gap-2 px-2 pt-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{c.nome}</div>
                <div className="truncate text-xs text-stone-500">{c.local}</div>
              </div>
              <Link href={`/ao-vivo/${c.id}`} className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-marca-700 hover:bg-marca-50">
                <History className="h-4 w-4" />
                {c.dias > 0 ? "Gravações" : "Abrir"}
              </Link>
            </div>
          </Cartao>
        ))}
      </div>
    </>
  );
}
