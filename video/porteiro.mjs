// Porteiro das gravações — roda ao lado do MediaMTX, no servidor de vídeo.
//
// O MediaMTX entrega o trecho gravado de uma vez só, sem aceitar pedidos por
// partes (Range), e o Safari do iPhone não toca vídeo assim. O porteiro pega o
// trecho pronto do MediaMTX, guarda por uma hora e entrega por partes.
//   GET /lista   → repassa a lista de gravações (só o site, com o segredo)
//   GET /video   → o trecho, depois de perguntar ao site se a pessoa pode
//   GET /estado  → espaço em disco (só o site)

import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, statfs, utimes } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const { SITE_URL, VIDEO_SEGREDO } = process.env;
if (!SITE_URL || !VIDEO_SEGREDO) {
  console.error("[porteiro] defina SITE_URL e VIDEO_SEGREDO.");
  process.exit(1);
}
const MEDIAMTX = process.env.MEDIAMTX_PLAYBACK || "http://mediamtx:9996";
const GRAVACOES = process.env.PASTA_GRAVACOES || "/gravacoes";
const TEMPORARIOS = process.env.PASTA_TEMPORARIOS || "/temporarios";
const PORTA = Number(process.env.PORTA || 9990);
const LIMITE_BYTES = Number(process.env.TEMPORARIOS_GB || 20) * 1024 ** 3;
const GUARDAR_MS = 60 * 60 * 1000;
const SEGUNDOS_MAXIMO = 600;

const basic = `Basic ${Buffer.from(`sistema:${VIDEO_SEGREDO}`).toString("base64")}`;
const resumo = (t) => createHash("sha256").update(t).digest();
const eOSite = (req) => timingSafeEqual(resumo(req.headers.authorization ?? ""), resumo(basic));

async function autorizado(url) {
  const r = await fetch(`${SITE_URL.replace(/\/+$/, "")}/api/video/autorizar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "playback", path: url.searchParams.get("path") ?? "", query: url.search.slice(1) }),
    signal: AbortSignal.timeout(8000),
  });
  return r.ok;
}

const fazendo = new Map(); // dois pedidos do mesmo trecho esperam o mesmo arquivo

async function preparar(codigo, inicio, segundos) {
  const nome = `${createHash("sha1").update(`${codigo}|${inicio}|${segundos}`).digest("hex")}.mp4`;
  const arquivo = path.join(TEMPORARIOS, nome);
  try {
    await stat(arquivo);
    const agora = new Date();
    await utimes(arquivo, agora, agora); // em uso: não apagar agora
    return arquivo;
  } catch {}
  if (!fazendo.has(nome)) {
    fazendo.set(
      nome,
      (async () => {
        const q = new URLSearchParams({ path: codigo, start: inicio, duration: String(segundos), format: "mp4" });
        const r = await fetch(`${MEDIAMTX}/get?${q}`, { headers: { Authorization: basic } });
        if (!r.ok || !r.body) throw Object.assign(new Error(`MediaMTX ${r.status}`), { status: r.status === 404 ? 404 : 502 });
        const parcial = `${arquivo}.parcial`;
        try {
          await pipeline(Readable.fromWeb(r.body), createWriteStream(parcial));
          await rename(parcial, arquivo);
        } catch (e) {
          await rm(parcial, { force: true });
          throw e;
        }
        return arquivo;
      })().finally(() => fazendo.delete(nome)),
    );
  }
  return fazendo.get(nome);
}

async function entregar(req, res, arquivo, baixarComo) {
  const { size } = await stat(arquivo);
  const cabecalhos = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    ...(baixarComo ? { "Content-Disposition": `attachment; filename="${baixarComo}"` } : {}),
  };
  let de = 0;
  let ate = size - 1;
  const parte = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (parte && (parte[1] || parte[2])) {
    if (parte[1]) {
      de = Number(parte[1]);
      if (parte[2]) ate = Math.min(Number(parte[2]), size - 1);
    } else {
      de = Math.max(size - Number(parte[2]), 0);
    }
    if (de > ate) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { ...cabecalhos, "Content-Range": `bytes ${de}-${ate}/${size}`, "Content-Length": ate - de + 1 });
  } else {
    res.writeHead(200, { ...cabecalhos, "Content-Length": size });
  }
  if (req.method === "HEAD") return void res.end();
  // a pessoa fechar o vídeo no meio é normal
  await pipeline(createReadStream(arquivo, { start: de, end: ate }), res).catch(() => {});
}

async function limpar() {
  const arquivos = [];
  for (const nome of await readdir(TEMPORARIOS)) {
    if (!/^[0-9a-f]{40}\.mp4(\.parcial)?$/.test(nome)) continue;
    const caminho = path.join(TEMPORARIOS, nome);
    const s = await stat(caminho).catch(() => null);
    if (s) arquivos.push({ caminho, quando: s.mtimeMs, bytes: s.size });
  }
  arquivos.sort((a, b) => b.quando - a.quando); // os mais novos ficam
  let soma = 0;
  for (const a of arquivos) {
    soma += a.bytes;
    if (Date.now() - a.quando > GUARDAR_MS || soma > LIMITE_BYTES) await rm(a.caminho, { force: true }).catch(() => {});
  }
}

await mkdir(TEMPORARIOS, { recursive: true });
setInterval(() => limpar().catch((e) => console.error("[porteiro] limpeza:", e.message)), 5 * 60 * 1000);

createServer(async (req, res) => {
  const fim = (codigo, texto = "") => res.writeHead(codigo, { "Content-Type": "text/plain; charset=utf-8" }).end(texto);
  try {
    if (req.method !== "GET" && req.method !== "HEAD") return fim(405);
    const url = new URL(req.url, "http://porteiro");

    if (url.pathname === "/estado") {
      if (!eOSite(req)) return fim(401);
      const d = await statfs(GRAVACOES);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ livre: d.bavail * d.bsize, total: d.blocks * d.bsize }));
    }
    if (url.pathname === "/lista") {
      if (!eOSite(req)) return fim(401);
      const r = await fetch(`${MEDIAMTX}/list${url.search}`, { headers: { Authorization: basic } });
      res.writeHead(r.status, { "Content-Type": "application/json" });
      return res.end(await r.text());
    }
    if (url.pathname === "/video") {
      const codigo = url.searchParams.get("path") ?? "";
      const inicio = url.searchParams.get("start") ?? "";
      const segundos = Number(url.searchParams.get("duration"));
      if (!/^cam_[a-z0-9]{12}$/.test(codigo) || Number.isNaN(Date.parse(inicio)) || !(segundos > 0 && segundos <= SEGUNDOS_MAXIMO)) {
        return fim(400, "Pedido inválido.");
      }
      if (!(await autorizado(url))) return fim(401, "Sem permissão para ver esta gravação.");
      const arquivo = await preparar(codigo, inicio, segundos);
      const nome = url.searchParams.has("baixar") ? `patrulha-${inicio.slice(0, 19).replace(/\D/g, "-")}.mp4` : null;
      return await entregar(req, res, arquivo, nome);
    }
    return fim(404);
  } catch (e) {
    console.error("[porteiro]", e.message);
    if (!res.headersSent) fim(e.status ?? 502, "Não consegui abrir a gravação.");
    else res.destroy();
  }
}).listen(PORTA, () => console.log(`[porteiro] na porta ${PORTA}`));
