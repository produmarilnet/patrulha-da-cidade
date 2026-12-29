"use client";

import { useFormState, useFormStatus } from "react-dom";
import type { Resultado } from "@/lib/resultado";
import { Botao } from "./ui";

/** Botão que chama uma ação e mostra embaixo o que ela respondeu. */
export function BotaoResultado({
  acao,
  children,
  confirmar,
  variante = "secundario",
}: {
  acao: (anterior: Resultado) => Promise<Resultado>;
  children: string;
  confirmar?: string;
  variante?: "primario" | "secundario" | "fantasma";
}) {
  const [estado, enviar] = useFormState(acao, { ok: false });
  return (
    <form
      action={enviar}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      <Interno variante={variante}>{children}</Interno>
      {estado.erro && <p className="mt-1 max-w-md text-sm text-red-700">{estado.erro}</p>}
      {estado.ok && estado.mensagem && <p className="mt-1 text-sm text-green-700">{estado.mensagem}</p>}
    </form>
  );
}

function Interno({ children, variante }: { children: string; variante: "primario" | "secundario" | "fantasma" }) {
  const { pending } = useFormStatus();
  return (
    <Botao variante={variante} disabled={pending}>
      {pending ? "Aguarde…" : children}
    </Botao>
  );
}
