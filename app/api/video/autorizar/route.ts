import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { podeAssistir } from "@/lib/direitos";
import { decifrar, iguais, lerPasse } from "@/lib/segredo";

export const dynamic = "force-dynamic";

/** Depois disso a sessão ao vivo cai e a tela abre outra: quem perdeu o direito para aqui. */
const MINUTOS_DA_SESSAO = 20;

const nao = () => new NextResponse(null, { status: 401 });

/**
 * O servidor de vídeo (MediaMTX e porteiro) pergunta aqui antes de deixar
 * qualquer um publicar, assistir, ver gravação ou mexer na configuração.
 */
export async function POST(req: NextRequest) {
  const p = (await req.json().catch(() => null)) as Record<string, string> | null;
  if (!p) return nao();
  const { action, path: codigo = "", user = "", password = "" } = p;
  const query = new URLSearchParams(p.query ?? "");

  const segredo = process.env.VIDEO_SEGREDO;
  const eOSistema = Boolean(segredo) && user === "sistema" && iguais(password, segredo!);

  if (action === "api" || action === "metrics") return eOSistema ? new NextResponse(null, { status: 200 }) : nao();

  if (action === "publish") {
    const [c] = await sql<{ chave_cifrada: string }[]>`
      select chave_cifrada from cameras where codigo = ${codigo} and modo = 'envio' and ativa and chave_cifrada is not null`;
    return c && iguais(password || query.get("pass") || "", decifrar(c.chave_cifrada))
      ? new NextResponse(null, { status: 200 })
      : nao();
  }

  if (action === "playback" && eOSistema) return new NextResponse(null, { status: 200 });

  if (action === "read" || action === "playback") {
    const passe = lerPasse(query.get("passe") ?? "");
    if (!passe || passe.camera !== codigo || passe.acao !== action) return nao();
    // O passe só abre pela internet do site (HLS); RTSP e RTMP ficam fora.
    if (action === "read" && p.protocol !== "hls") return nao();
    let inicio: Date | undefined;
    if (action === "playback") {
      inicio = new Date(query.get("start") ?? "");
      if (Number.isNaN(inicio.getTime())) return nao();
    }
    if (!(await podeAssistir(passe.usuario, codigo, inicio))) return nao();
    if (action === "playback") return new NextResponse(null, { status: 200 });
    return NextResponse.json({ expireAt: new Date(Date.now() + MINUTOS_DA_SESSAO * 60_000).toISOString() });
  }
  return nao();
}
