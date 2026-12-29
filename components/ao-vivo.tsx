"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Play, Square, VideoOff } from "lucide-react";
import { abrirAoVivo } from "@/app/(app)/ao-vivo/actions";
import { cn } from "@/lib/utils";

/**
 * Uma câmera ao vivo. Só puxa vídeo depois do toque (numa tela com várias
 * câmeras, abrir todas gastaria a internet do celular) e solta ao sair da tela.
 * O servidor encerra a sessão de tempos em tempos: aqui se pede outra, e quem
 * perdeu o direito recebe a recusa nessa hora.
 */
export function AoVivo({ id, nome, online, abrirJa = false }: { id: string; nome: string; online: boolean; abrirJa?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const hls = useRef<Hls | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>();
  const falhas = useRef(0);
  const vez = useRef(0); // descarta resposta de uma abertura que já foi cancelada
  const [ligado, setLigado] = useState(abrirJa);
  const [tocando, setTocando] = useState(false);
  const [erro, setErro] = useState("");

  const soltar = useCallback(() => {
    vez.current++;
    clearTimeout(espera.current);
    hls.current?.destroy();
    hls.current = null;
    const v = video.current;
    if (v) {
      v.onerror = null;
      v.removeAttribute("src");
      v.load();
    }
    setTocando(false);
  }, []);

  const abrir = useCallback(async () => {
    soltar();
    const minhaVez = vez.current;
    const v = video.current;
    if (!v) return;

    const tentarDeNovo = () => {
      if (minhaVez !== vez.current) return;
      soltar();
      falhas.current++;
      if (falhas.current > 6) {
        setErro("A câmera não respondeu. Toque para tentar de novo.");
        setLigado(false);
        return;
      }
      espera.current = setTimeout(abrir, Math.min(1000 * falhas.current, 5000));
    };

    let r: Awaited<ReturnType<typeof abrirAoVivo>>;
    try {
      r = await abrirAoVivo(id);
    } catch {
      return tentarDeNovo(); // sem internet agora
    }
    if (minhaVez !== vez.current) return;
    if ("erro" in r) {
      setErro(r.erro);
      setLigado(false);
      return;
    }

    // O iPhone toca HLS sozinho e não tem MediaSource; os outros usam o hls.js.
    if ("MediaSource" in window) {
      const { default: HlsJs } = await import("hls.js");
      if (minhaVez !== vez.current) return;
      const h = new HlsJs({ liveSyncDurationCount: 2, maxBufferLength: 12 });
      hls.current = h;
      h.on(HlsJs.Events.ERROR, (_, e) => {
        if (e.fatal) tentarDeNovo();
      });
      h.loadSource(r.url);
      h.attachMedia(v);
    } else {
      v.onerror = tentarDeNovo;
      v.src = r.url;
    }
    v.play().catch(() => {}); // sem som, o navegador deixa tocar sozinho
  }, [id, soltar]);

  useEffect(() => {
    if (!ligado) return;
    falhas.current = 0;
    abrir();
    // Aba escondida ou celular bloqueado: para de baixar; na volta, abre de novo.
    const aoMudar = () => (document.visibilityState === "visible" ? abrir() : soltar());
    document.addEventListener("visibilitychange", aoMudar);
    return () => {
      document.removeEventListener("visibilitychange", aoMudar);
      soltar();
    };
  }, [ligado, abrir, soltar]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-stone-900 text-white">
      <video
        ref={video}
        muted
        playsInline
        controls={tocando}
        onPlaying={() => {
          falhas.current = 0;
          setTocando(true);
        }}
        className={cn("h-full w-full object-contain", !tocando && "invisible")}
        aria-label={`Ao vivo: ${nome}`}
      />
      {!tocando && (
        <button
          type="button"
          disabled={ligado}
          onClick={() => {
            setErro("");
            setLigado(true);
          }}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm"
        >
          {ligado ? (
            "Abrindo a câmera…"
          ) : (
            <>
              {online || erro ? <Play className="h-10 w-10" /> : <VideoOff className="h-8 w-8 text-stone-400" />}
              <span className={cn(!online && "text-stone-300")}>
                {erro || (online ? "Ver ao vivo" : "Câmera fora do ar. Toque para tentar.")}
              </span>
            </>
          )}
        </button>
      )}
      {tocando && (
        <>
          <span className="pointer-events-none absolute left-2 top-2 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold">AO VIVO</span>
          <button
            type="button"
            onClick={() => setLigado(false)}
            aria-label={`Parar ${nome}`}
            className="absolute right-2 top-2 rounded-md bg-black/50 p-2 hover:bg-black/70"
          >
            <Square className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}
