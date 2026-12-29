"use client";

import { useFormState, useFormStatus } from "react-dom";
import type { Resultado } from "@/lib/resultado";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  nome: string;
  escolhida: boolean;
  /** Texto embaixo do nome (prazo de troca, saiu da oferta…). */
  detalhe?: string;
  podeMexer: boolean;
};

/** Lista de câmeras de uma assinatura, com um botão em cada uma. */
export function EscolhaDeCameras({
  itens,
  acao,
}: {
  itens: Item[];
  acao: (cameraId: string, escolher: boolean, anterior: Resultado) => Promise<Resultado>;
}) {
  return (
    <ul className="divide-y divide-stone-100">
      {itens.map((i) => (
        <Linha key={`${i.id}-${i.escolhida}`} item={i} acao={acao.bind(null, i.id, !i.escolhida)} />
      ))}
    </ul>
  );
}

function Linha({ item, acao }: { item: Item; acao: (anterior: Resultado) => Promise<Resultado> }) {
  const [estado, enviar] = useFormState(acao, { ok: false });
  return (
    <li className="py-2">
      <form
        action={enviar}
        onSubmit={(e) => {
          if (item.escolhida && !window.confirm(`Tirar "${item.nome}"? A vaga fica livre para outra câmera.`)) e.preventDefault();
        }}
        className="flex items-center gap-3"
      >
        <div className="min-w-0 flex-1 text-sm">
          <div className={cn(item.escolhida && "font-semibold")}>{item.nome}</div>
          {item.detalhe && <div className="text-xs text-stone-500">{item.detalhe}</div>}
        </div>
        {item.podeMexer && <Botao escolhida={item.escolhida} />}
      </form>
      {estado.erro && <p className="mt-1 text-sm text-red-700">{estado.erro}</p>}
    </li>
  );
}

function Botao({ escolhida }: { escolhida: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className={cn(
        "h-10 shrink-0 rounded-lg px-4 text-sm font-medium disabled:opacity-50",
        escolhida ? "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50" : "bg-marca-600 text-white hover:bg-marca-700",
      )}
    >
      {pending ? "Salvando…" : escolhida ? "Tirar" : "Escolher"}
    </button>
  );
}
