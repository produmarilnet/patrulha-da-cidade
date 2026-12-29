import { sql } from "./db";
import { assinarPasse, decifrar } from "./segredo";
import type { Camera } from "./types";

// ── Conversa com o servidor de vídeo ───────────────────────────────────────
// VIDEO_URL é o endereço público dele (https). O Caddy de lá reparte:
//   /controle → MediaMTX (cadastro das câmeras)   — só o site, com VIDEO_SEGREDO
//   /aovivo   → MediaMTX (HLS)                    — com o passe da pessoa
//   /gravacao → porteiro (video/porteiro.mjs)     — com o passe da pessoa
// O banco do site manda: a rotina leva as câmeras para lá a cada minuto.

export const videoConfigurado = () => Boolean(process.env.VIDEO_URL && process.env.VIDEO_SEGREDO);

const base = () => (process.env.VIDEO_URL ?? "").replace(/\/+$/, "");

export function enderecoRtmp(): string {
  return process.env.VIDEO_RTMP || `rtmp://${videoConfigurado() ? new URL(base()).hostname : "servidor-de-video"}:1935`;
}

async function pedir(caminho: string, opcoes: { method?: string; body?: unknown } = {}): Promise<Response> {
  if (!videoConfigurado()) throw new Error("Servidor de vídeo não configurado.");
  return fetch(base() + caminho, {
    method: opcoes.method ?? "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`sistema:${process.env.VIDEO_SEGREDO}`).toString("base64")}`,
      ...(opcoes.body ? { "Content-Type": "application/json" } : {}),
    },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

async function pedirJson<T>(caminho: string): Promise<T> {
  const r = await pedir(caminho);
  if (!r.ok) throw new Error(`Servidor de vídeo respondeu ${r.status} em ${caminho}`);
  return (await r.json()) as T;
}

/** Como a câmera deve estar configurada no MediaMTX. */
function configuracao(c: Camera): Record<string, string | boolean> {
  return {
    // Câmera desativada continua cadastrada lá, sem receber nem gravar: assim a
    // limpeza das gravações antigas dela continua acontecendo.
    source: c.ativa && c.modo === "busca" ? decifrar(c.rtsp_cifrado!) : "publisher",
    rtspTransport: "tcp",
    record: c.ativa && c.gravar,
    recordDeleteAfter: `${c.dias_gravacao * 24}h0m0s`,
  };
}

/** "168h0m0s", "168h" e "7d" são a mesma coisa. */
function horas(d: unknown): number {
  let total = 0;
  for (const [, n, u] of String(d).matchAll(/([\d.]+)(d|h|m|s)/g)) {
    total += Number(n) * { d: 24, h: 1, m: 1 / 60, s: 1 / 3600 }[u as "d" | "h" | "m" | "s"];
  }
  return Math.round(total);
}

type ListaDePaths<T> = { pageCount: number; items: T[] };

async function todos<T>(caminho: string): Promise<T[]> {
  const itens: T[] = [];
  for (let pagina = 0; ; pagina++) {
    const r = await pedirJson<ListaDePaths<T>>(`${caminho}?itemsPerPage=500&page=${pagina}`);
    itens.push(...r.items);
    if (pagina + 1 >= r.pageCount) return itens;
  }
}

/** Deixa o servidor de vídeo igual ao cadastro e traz quem está no ar. */
export async function sincronizarVideo(): Promise<void> {
  const cameras = await sql<Camera[]>`select * from cameras`;
  const la = new Map(
    (await todos<Record<string, unknown> & { name: string }>("/controle/v3/config/paths/list")).map((p) => [p.name, p]),
  );
  for (const c of cameras) {
    let quer: Record<string, string | boolean>;
    try {
      quer = configuracao(c);
    } catch {
      console.error(`[video] não consegui decifrar o endereço de ${c.codigo}`);
      continue;
    }
    const tem = la.get(c.codigo);
    const igual =
      tem &&
      tem.source === quer.source &&
      tem.record === quer.record &&
      horas(tem.recordDeleteAfter) === horas(quer.recordDeleteAfter);
    if (igual) continue;
    const r = await pedir(`/controle/v3/config/paths/replace/${c.codigo}`, { method: "POST", body: quer });
    // Só o código do erro: a resposta pode repetir o endereço com a senha da câmera.
    if (!r.ok) console.error(`[video] ${c.codigo} não foi aceita: ${r.status}`);
  }

  const noAr = (await todos<{ name: string; online?: boolean; ready?: boolean }>("/controle/v3/paths/list"))
    .filter((p) => p.online ?? p.ready)
    .map((p) => p.name);
  await sql`
    update cameras set online = codigo = any(${noAr}), online_mudou_em = now()
    where online <> (codigo = any(${noAr}))`;
}

/** Depois de salvar uma câmera: tenta na hora; se falhar, a rotina leva em até um minuto. */
export async function tentarSincronizar(): Promise<boolean> {
  if (!videoConfigurado()) return false;
  try {
    await sincronizarVideo();
    return true;
  } catch (e) {
    console.error("[video] sincronização falhou:", (e as Error).message);
    return false;
  }
}

/** Corta quem está assistindo ao vivo agora (assinatura mudou, cliente suspenso, câmera trocada). */
export async function derrubarAoVivo(codigos?: string[]): Promise<void> {
  if (!videoConfigurado()) return;
  try {
    const sessoes = await todos<{ id: string; path: string }>("/controle/v3/hls/sessions/list");
    await Promise.all(
      sessoes
        .filter((s) => !codigos || codigos.includes(s.path))
        .map((s) => pedir(`/controle/v3/hls/sessions/kick/${s.id}`, { method: "POST" })),
    );
  } catch (e) {
    console.error("[video] não consegui derrubar as sessões:", (e as Error).message);
  }
}

export function urlAoVivo(usuarioId: string, codigo: string): string {
  // Vale 5 minutos só para abrir; depois de aberta, a sessão segue sozinha.
  const passe = assinarPasse({ usuario: usuarioId, camera: codigo, acao: "read", ate: Date.now() + 5 * 60_000 });
  // cookieCheck=1 pula o redirecionamento do MediaMTX, que não sabe que está dentro
  // de /aovivo, e faz a sessão ir no endereço em vez de em cookie (o iPhone barra).
  return `${base()}/aovivo/${codigo}/index.m3u8?cookieCheck=1&passe=${encodeURIComponent(passe)}`;
}

export function urlGravacao(usuarioId: string, codigo: string, inicio: string, segundos: number): string {
  const passe = assinarPasse({ usuario: usuarioId, camera: codigo, acao: "playback", ate: Date.now() + 3 * 3600_000 });
  return `${base()}/gravacao/video?${new URLSearchParams({ path: codigo, start: inicio, duration: String(segundos), passe })}`;
}

export type Trecho = { inicio: string; segundos: number };
export const SEGUNDOS_DO_TRECHO = 300;

/** O que há gravado entre dois momentos, repartido em blocos de até 5 minutos alinhados no relógio. */
export async function trechosGravados(codigo: string, de: Date, ate: Date): Promise<Trecho[]> {
  const q = new URLSearchParams({ path: codigo, start: de.toISOString(), end: ate.toISOString() });
  const r = await pedir(`/gravacao/lista?${q}`);
  if (r.status === 404) return []; // nada gravado
  if (!r.ok) throw new Error(`Servidor de vídeo respondeu ${r.status} na lista de gravações`);
  const partes = (await r.json()) as { start: string; duration: number }[];
  const trechos: Trecho[] = [];
  const passo = SEGUNDOS_DO_TRECHO * 1000;
  for (const p of partes) {
    let t = Math.max(Date.parse(p.start), de.getTime());
    const fim = Math.min(Date.parse(p.start) + p.duration * 1000, ate.getTime());
    while (fim - t >= 2000) {
      const corte = Math.min((Math.floor(t / passo) + 1) * passo, fim);
      if (corte - t >= 2000) trechos.push({ inicio: new Date(t).toISOString(), segundos: Math.round((corte - t) / 100) / 10 });
      t = corte;
    }
  }
  return trechos;
}

export async function discoDoVideo(): Promise<{ livre: number; total: number } | null> {
  try {
    return await pedirJson<{ livre: number; total: number }>("/gravacao/estado");
  } catch {
    return null;
  }
}
