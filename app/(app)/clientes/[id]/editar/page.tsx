import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Cliente } from "@/lib/types";
import { Assistente } from "@/components/assistente";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";
import { salvarCliente } from "../../actions";
import { CamposCliente } from "../../campos-cliente";

export default async function EditarClientePage({ params }: { params: { id: string } }) {
  await exigirUsuario("gerenciarClientes");
  const [c] = await sql<Cliente[]>`select * from v_clientes where id = ${params.id}`;
  if (!c) notFound();
  return (
    <>
      <Voltar href={`/clientes/${c.id}`}>{c.nome}</Voltar>
      <Titulo>Alterar cliente</Titulo>
      <Cartao className="max-w-xl">
        <Assistente acao={salvarCliente.bind(null, c.id)} comecarNaConferencia>
          <CamposCliente cliente={c} />
        </Assistente>
      </Cartao>
    </>
  );
}
