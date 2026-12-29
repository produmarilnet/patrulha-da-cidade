import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Assinatura } from "@/lib/types";
import { hoje } from "@/lib/utils";
import { Assistente } from "@/components/assistente";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";
import { salvarAssinatura } from "../../actions";
import { CamposAssinatura } from "./campos-assinatura";

export default async function AssinaturaPage({ params, searchParams }: { params: { id: string }; searchParams: { alterar?: string } }) {
  await exigirUsuario("gerenciarClientes");
  const [c] = await sql<{ id: string; nome: string }[]>`select id, nome from clientes where id = ${params.id}`;
  if (!c) notFound();
  const [a] = searchParams.alterar
    ? await sql<Assinatura[]>`select * from assinaturas where id = ${searchParams.alterar} and cliente_id = ${c.id} and ativa`
    : [];
  if (searchParams.alterar && !a) notFound();
  const locais = await sql<{ id: string; nome: string; preco_camera: number; cameras: number }[]>`
    select l.id, l.nome, l.preco_camera, (select count(*) from cameras cam where cam.local_id = l.id and cam.ativa
      and (cam.visibilidade = 'assinantes' or cam.dono_cliente_id = ${c.id}))::int as cameras
    from locais l where l.ativo or l.id = ${a?.local_id ?? null} order by l.nome`;
  return (
    <>
      <Voltar href={`/clientes/${c.id}`}>{c.nome}</Voltar>
      <Titulo>{a ? "Alterar assinatura" : "Nova assinatura"}</Titulo>
      <Cartao className="max-w-xl">
        {locais.length === 0 ? (
          <p className="text-sm text-stone-600">Ainda não há local cadastrado. Peça ao técnico para cadastrar em Locais.</p>
        ) : (
          <Assistente acao={salvarAssinatura.bind(null, c.id, a?.id ?? null)} comecarNaConferencia={!!a} textoBotao="Salvar assinatura">
            <CamposAssinatura locais={[...locais]} assinatura={a} hoje={hoje()} />
          </Assistente>
        )}
      </Cartao>
    </>
  );
}
