import { sql } from "@/lib/db";

export async function opcoesDaCamera(): Promise<{ locais: { id: string; nome: string }[]; clientes: { id: string; nome: string }[] }> {
  const [locais, clientes] = await Promise.all([
    sql<{ id: string; nome: string }[]>`select id, nome from locais where ativo order by nome`,
    sql<{ id: string; nome: string }[]>`select id, nome from clientes where ativo order by nome`,
  ]);
  return { locais: [...locais], clientes: [...clientes] };
}
