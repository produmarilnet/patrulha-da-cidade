"use client";

import { useRef, useState } from "react";
import { Download } from "lucide-react";
import { abrirGravacao } from "@/app/(app)/ao-vivo/actions";
import { Aviso } from "./ui";
import { cn } from "@/lib/utils";

type Trecho = { inicio: string; segundos: number };

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/** Os trechos gravados no dia, por hora. Tocou num, assiste; no fim, emenda o seguinte. */
export function Gravacoes({ cameraId, trechos }: { cameraId: string; trechos: Trecho[] }) {
  const [atual, setAtual] = useState<number | null>(null);
  const [url, setUrl] = useState("");
  const [erro, setErro] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const vez = useRef(0);

  async function tocar(i: number, rolar = true) {
    const minhaVez = ++vez.current;
    setAtual(i);
    setUrl("");
    setErro("");
    if (rolar) caixa.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    try {
      const r = await abrirGravacao(cameraId, trechos[i].inicio, trechos[i].segundos);
      if (minhaVez !== vez.current) return;
      if ("erro" in r) setErro(r.erro);
      else setUrl(r.url);
    } catch {
      if (minhaVez === vez.current) setErro("Sem conexão. Toque no horário de novo.");
    }
  }

  const horas = new Map<string, number[]>();
  trechos.forEach((t, i) => {
    const h = hora(t.inicio).slice(0, 2);
    horas.set(h, [...(horas.get(h) ?? []), i]);
  });

  return (
    <div className="flex flex-col gap-4">
      <div ref={caixa} className={cn("scroll-mt-20", atual === null && "hidden")}>
        <div className="aspect-video overflow-hidden rounded-lg bg-stone-900">
          {url && (
            <video
              key={url}
              src={url}
              controls
              autoPlay
              muted
              playsInline
              onError={() => setErro("Não consegui abrir este trecho. Toque no horário de novo.")}
              onEnded={() => atual !== null && atual + 1 < trechos.length && tocar(atual + 1, false)}
              className="h-full w-full object-contain"
            />
          )}
          {!url && !erro && <div className="flex h-full items-center justify-center text-sm text-white">Preparando a gravação…</div>}
        </div>
        {erro && (
          <div className="mt-2">
            <Aviso>{erro}</Aviso>
          </div>
        )}
        {atual !== null && (
          <div className="mt-2 flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">Gravação das {hora(trechos[atual].inicio)}</span>
            {url && (
              <a href={`${url}&baixar=1`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-marca-700 hover:bg-marca-50">
                <Download className="h-4 w-4" />
                Baixar trecho
              </a>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {[...horas].map(([h, indices]) => (
          <div key={h}>
            <div className="mb-1 text-xs font-semibold text-stone-500">{h}h</div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
              {indices.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => tocar(i)}
                  className={cn(
                    "h-10 rounded-md border text-sm",
                    i === atual ? "border-marca-600 bg-marca-600 font-semibold text-white" : "border-stone-300 bg-white hover:bg-stone-50",
                  )}
                >
                  {hora(trechos[i].inicio)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
