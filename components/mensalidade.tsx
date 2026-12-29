import Link from "next/link";
import type { ReactNode } from "react";
import type { Mensalidade } from "@/lib/types";
import { classeBotao, Etiqueta } from "./ui";
import { Copiar } from "./copiar";
import { cameras, formatarData, formatarDinheiro, hoje, nomeDoMes } from "@/lib/utils";

/** Uma mensalidade na lista: a do cliente mostra como pagar; a da equipe recebe as ações em `children`. */
export function LinhaMensalidade({ m, cliente, children }: { m: Mensalidade; cliente?: { id: string; nome: string }; children?: ReactNode }) {
  const vencida = m.situacao === "aberta" && m.vencimento < hoje();
  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {cliente ? (
              <Link href={`/clientes/${cliente.id}`} className="hover:text-marca-700">
                {cliente.nome}
              </Link>
            ) : (
              nomeDoMes(m.competencia.slice(0, 7))
            )}
          </div>
          <div className="text-xs text-stone-500">
            {m.itens.map((i) => `${i.local}: ${cameras(i.quantidade)}`).join(" · ")}
          </div>
          <div className="text-xs text-stone-500">
            {m.situacao === "paga"
              ? `Paga em ${formatarData(m.paga_em)}${m.forma ? ` · ${m.forma}` : ""}`
              : `Vence em ${formatarData(m.vencimento)}`}
          </div>
        </div>
        <span className="font-semibold">{formatarDinheiro(m.valor)}</span>
        {m.situacao === "paga" ? (
          <Etiqueta cor="verde">Paga</Etiqueta>
        ) : m.situacao === "cancelada" ? (
          <Etiqueta cor="cinza">Cancelada</Etiqueta>
        ) : vencida ? (
          <Etiqueta cor="vermelho">Vencida</Etiqueta>
        ) : (
          <Etiqueta cor="amarelo">Aberta</Etiqueta>
        )}
      </div>
      {m.situacao === "aberta" && (m.pix || m.linha_digitavel || m.boleto_url) && (
        <div className="flex flex-wrap gap-2">
          {m.pix && <Copiar texto={m.pix}>Copiar Pix</Copiar>}
          {m.linha_digitavel && <Copiar texto={m.linha_digitavel}>Copiar código de barras</Copiar>}
          {m.boleto_url && (
            <a href={m.boleto_url} target="_blank" rel="noreferrer" className={classeBotao("secundario")}>
              Abrir boleto
            </a>
          )}
        </div>
      )}
      {children}
    </li>
  );
}
