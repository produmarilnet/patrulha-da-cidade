import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Tudo o que é cifrado ou assinado sai de SISTEMA_SEGREDO. Trocar esse valor
// inutiliza os endereços RTSP e as chaves de envio guardados: teria de
// cadastrar de novo.

function chave(uso: string): Buffer {
  const s = process.env.SISTEMA_SEGREDO;
  if (!s || s.length < 32) throw new Error("SISTEMA_SEGREDO não definido (mínimo 32 caracteres).");
  return createHash("sha256").update(`${uso}:${s}`).digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave("cifra"), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString("base64");
}

export function decifrar(cifrado: string): string {
  const b = Buffer.from(cifrado, "base64");
  const d = createDecipheriv("aes-256-gcm", chave("cifra"), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

export function iguais(a: string, b: string): boolean {
  const h = (t: string) => createHash("sha256").update(t).digest();
  return timingSafeEqual(h(a), h(b));
}

export type Passe = { usuario: string; camera: string; acao: "read" | "playback"; ate: number };

/** Passe curto que o navegador apresenta ao servidor de vídeo. */
export function assinarPasse(p: Passe): string {
  const corpo = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${corpo}.${createHmac("sha256", chave("passe")).update(corpo).digest("base64url")}`;
}

export function lerPasse(token: string): Passe | null {
  const [corpo, assinatura] = token.split(".");
  if (!corpo || !assinatura) return null;
  if (!iguais(assinatura, createHmac("sha256", chave("passe")).update(corpo).digest("base64url"))) return null;
  try {
    const p = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")) as Passe;
    return p.ate > Date.now() ? p : null;
  } catch {
    return null;
  }
}
