import { rotinaDaCobranca } from "./cobranca";
import { sincronizarVideo, videoConfigurado } from "./video";

// Roda dentro do próprio site (instrumentation.ts), sem agendador externo:
// a cada minuto acerta o servidor de vídeo; a cada hora cuida da cobrança.
// Cada tarefa espera a anterior terminar e nunca derruba o site.

const global = globalThis as unknown as { rotinaLigada?: boolean };

function repetir(nome: string, segundos: number, tarefa: () => Promise<void>) {
  let ultimoErro = "";
  const rodar = async () => {
    try {
      await tarefa();
      ultimoErro = "";
    } catch (e) {
      // O mesmo erro todo minuto encheria o log: só o primeiro de cada tipo.
      const erro = (e as Error).message;
      if (erro !== ultimoErro) console.error(`[rotina ${nome}]`, erro);
      ultimoErro = erro;
    }
    setTimeout(rodar, segundos * 1000).unref();
  };
  setTimeout(rodar, 5000).unref();
}

export function ligarRotina() {
  if (global.rotinaLigada) return;
  global.rotinaLigada = true;
  repetir("vídeo", 60, async () => {
    if (videoConfigurado()) await sincronizarVideo();
  });
  repetir("cobrança", 3600, rotinaDaCobranca);
}
