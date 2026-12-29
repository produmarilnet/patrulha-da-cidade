import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Local } from "@/lib/types";
import { cameras, cn, dinheiroParaCampo, formatarDinheiro } from "@/lib/utils";
import { Assistente, Passo } from "@/components/assistente";
import { BotaoAcao } from "@/components/formulario";
import { Voltar } from "@/components/navegar";
import { Campo, Cartao, Rotulo, Titulo } from "@/components/ui";
import { alternarLocal, salvarLocal } from "./actions";

export default async function LocaisPage({ searchParams }: { searchParams: { editar?: string } }) {
  await exigirUsuario("gerenciarCameras");
  const locais = await sql<(Local & { cameras: number })[]>`
    select l.*, (select count(*) from cameras where local_id = l.id and ativa)::int as cameras
    from locais l order by l.ativo desc, l.nome`;
  const editando = locais.find((l) => l.id === searchParams.editar);

  return (
    <>
      <Voltar href="/">Painel</Voltar>
      <Titulo>Locais</Titulo>
      {locais.length > 0 && !editando && (
        <Cartao className="mb-6 p-0">
          <ul className="divide-y divide-stone-100">
            {locais.map((l) => (
              <li key={l.id} className={cn("flex flex-wrap items-center gap-2 px-4 py-3", !l.ativo && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{l.nome}</div>
                  <div className="text-xs text-stone-500">
                    {[l.cidade, cameras(l.cameras), `${formatarDinheiro(l.preco_camera)} por câmera`].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <Link href={`/locais?editar=${l.id}`} className="rounded-lg px-3 py-2 text-sm text-marca-700 hover:bg-marca-50">
                  Alterar
                </Link>
                <BotaoAcao acao={alternarLocal.bind(null, l.id)} variante="fantasma">
                  {l.ativo ? "Desativar" : "Reativar"}
                </BotaoAcao>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      <Cartao className="max-w-xl">
        <h2 className="mb-3 font-semibold">{editando ? `Alterar ${editando.nome}` : "Novo local"}</h2>
        <Assistente
          key={editando?.id ?? "novo"}
          acao={salvarLocal.bind(null, editando?.id ?? null)}
          textoBotao={editando ? "Salvar" : "Cadastrar local"}
          limparAoSalvar={!editando}
          comecarNaConferencia={!!editando}
        >
          <Passo titulo="Onde é" dica="Um bairro, uma rua, uma praça, um condomínio. É o que o cliente contrata.">
            <Rotulo texto="Nome do local">
              <Campo name="nome" defaultValue={editando?.nome} required />
            </Rotulo>
            <Rotulo texto="Cidade (opcional)">
              <Campo name="cidade" defaultValue={editando?.cidade ?? ""} />
            </Rotulo>
          </Passo>
          <Passo titulo="Preço" dica="É só a sugestão: na assinatura dá para combinar outro valor.">
            <Rotulo texto="Preço por câmera ao mês (R$)">
              <Campo name="preco_camera" inputMode="decimal" defaultValue={editando ? dinheiroParaCampo(editando.preco_camera) : ""} />
            </Rotulo>
          </Passo>
        </Assistente>
      </Cartao>
    </>
  );
}
