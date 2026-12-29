import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Mensalidade } from "@/lib/types";
import { LinhaMensalidade } from "@/components/mensalidade";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";

export default async function FaturasPage() {
  const eu = await exigirUsuario();
  if (!eu.cliente_id) redirect("/");
  // cora_erro é recado interno: não vai para o cliente (a linha abaixo nem o mostra).
  const ms = await sql<Mensalidade[]>`
    select * from mensalidades where cliente_id = ${eu.cliente_id} and situacao <> 'cancelada'
    order by competencia desc limit 24`;
  return (
    <>
      <Voltar href="/ao-vivo">Minhas câmeras</Voltar>
      <Titulo>Mensalidades</Titulo>
      <Cartao className="p-0">
        {ms.length === 0 ? (
          <p className="p-4 text-sm text-stone-500">Nenhuma mensalidade ainda.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {ms.map((m) => (
              <LinhaMensalidade key={m.id} m={m} />
            ))}
          </ul>
        )}
      </Cartao>
    </>
  );
}
