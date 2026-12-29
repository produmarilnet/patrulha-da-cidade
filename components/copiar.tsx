"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Botao } from "./ui";

export function Copiar({ texto, children }: { texto: string; children: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Botao
      type="button"
      variante="secundario"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        } catch {
          window.prompt("Copie:", texto);
        }
      }}
    >
      {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      {copiado ? "Copiado" : children}
    </Botao>
  );
}
