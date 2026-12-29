import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { camerasDaAssinatura, DIAS_PARA_TROCAR } from "@/lib/assinaturas";
import { sql } from "@/lib/db";
import type { Assinatura } from "@/lib/types";
import { EscolhaDeCameras } from "@/components/escolha-de-cameras";
import { Voltar } from "@/components/navegar";
import { Aviso, Cartao, classeBotao, Titulo } from "@/components/ui";
import { alternarEscolha } from "./actions";

export default async function EscolherPage() {
  const eu = await exigirUsuario();
  if (!eu.cliente_id) redirect("/");
  const [[cliente], assinaturas] = await Promise.all([
    sql<{ suspenso: boolean }[]>`select suspenso from v_clientes where id = ${eu.cliente_id}`,
    sql<(Assinatura & { local: string })[]>`
      select a.*, l.nome as local from assinaturas a join locais l on l.id = a.local_id
      where a.cliente_id = ${eu.cliente_id} and a.ativa order by l.nome`,
  ]);
  const listas = await Promise.all(assinaturas.map((a) => camerasDaAssinatura(a.id)));

  return (
    <>
      <Voltar href="/ao-vivo">Minhas câmeras</Voltar>
      <Titulo>Escolher câmeras</Titulo>
      <p className="-mt-2 mb-4 text-sm text-stone-600">
        Escolha com calma: depois de escolhida, uma câmera só pode ser trocada após {DIAS_PARA_TROCAR} dias.
      </p>
      {cliente.suspenso && (
        <div className="mb-4">
          <Aviso>Seu acesso está suspenso. A escolha volta quando ele for liberado.</Aviso>
        </div>
      )}
      {assinaturas.length === 0 && <Cartao className="text-sm text-stone-600">Você ainda não tem uma assinatura ativa.</Cartao>}
      <div className="flex flex-col gap-4">
        {assinaturas.map((a, n) => {
          const escolhidas = listas[n].filter((c) => c.escolhida_em).length;
          const livres = a.quantidade - escolhidas;
          return (
            <Cartao key={a.id}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{a.local}</h2>
                <span className="text-sm text-stone-600">
                  {escolhidas} de {a.quantidade} escolhidas
                </span>
              </div>
              {listas[n].length === 0 && <p className="text-sm text-stone-500">Ainda não há câmera disponível neste local.</p>}
              <EscolhaDeCameras
                acao={alternarEscolha.bind(null, a.id)}
                itens={listas[n].map((c) => {
                  const troca = c.escolhida_em ? new Date(c.escolhida_em.getTime() + DIAS_PARA_TROCAR * 86400_000) : null;
                  const presa = !!troca && c.disponivel && troca > new Date();
                  return {
                    id: c.id,
                    nome: c.nome,
                    escolhida: !!c.escolhida_em,
                    detalhe: !c.disponivel
                      ? "Não está mais disponível. Tire para usar a vaga em outra."
                      : presa
                        ? `Pode trocar a partir de ${troca.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
                        : undefined,
                    podeMexer: !cliente.suspenso && (c.escolhida_em ? !presa : livres > 0),
                  };
                })}
              />
            </Cartao>
          );
        })}
      </div>
      {assinaturas.length > 0 && (
        <Link href="/ao-vivo" className={classeBotao("primario", "mt-4")}>
          Ver minhas câmeras
        </Link>
      )}
    </>
  );
}
