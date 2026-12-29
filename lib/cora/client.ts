import { requisitarCora } from "./http";
import type { CoraInvoiceRequest, CoraInvoiceResponse } from "./types";

// Mesma integração do PRODUMAR (Integração Direta, mTLS). A credencial fica no
// Ambiente do EasyPanel; sem ela o sistema cobra só com baixa manual.

export const coraConfigurada = () =>
  Boolean(process.env.CORA_CLIENT_ID && process.env.CORA_CERTIFICATE && process.env.CORA_PRIVATE_KEY);

const hostname = () =>
  process.env.CORA_ENV === "stage" ? "matls-clients.api.stage.cora.com.br" : "matls-clients.api.cora.com.br";

function credenciais() {
  if (!coraConfigurada()) throw new Error("Cora não configurada.");
  // Colado numa linha só, o certificado vem com "\n" escrito: volta a ser quebra de linha.
  const pem = (t: string) => t.replace(/\\n/g, "\n");
  return {
    clientId: process.env.CORA_CLIENT_ID!,
    cert: pem(process.env.CORA_CERTIFICATE!),
    key: pem(process.env.CORA_PRIVATE_KEY!),
  };
}

/** A Cora recusou o pedido (dado errado): repetir igual não adianta. */
export class RecusaDaCora extends Error {}

let tokenCache: { token: string; ate: number } | null = null;

async function token(): Promise<string> {
  if (tokenCache && tokenCache.ate > Date.now()) return tokenCache.token;
  const { clientId, cert, key } = credenciais();
  const body = `grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}`;
  const r = await requisitarCora({
    method: "POST",
    hostname: hostname(),
    path: "/token",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(Buffer.byteLength(body)),
    },
    body,
    cert,
    key,
  });
  if (r.status !== 200) throw new Error(`A Cora não aceitou a credencial (${r.status}).`);
  const { access_token, expires_in } = r.json as { access_token: string; expires_in: number };
  tokenCache = { token: access_token, ate: Date.now() + (expires_in - 60) * 1000 };
  return access_token;
}

async function chamar<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, chave?: string): Promise<T> {
  const { cert, key } = credenciais();
  const texto = body === undefined ? undefined : JSON.stringify(body);
  const headers: Record<string, string> = { Authorization: `Bearer ${await token()}`, accept: "application/json" };
  if (texto !== undefined) {
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(Buffer.byteLength(texto));
  }
  if (chave) headers["Idempotency-Key"] = chave;
  const pedir = () => requisitarCora({ method, hostname: hostname(), path, headers, body: texto, cert, key });

  // 429 = muitos pedidos seguidos: espera e tenta de novo, cada vez o dobro.
  let r = await pedir();
  for (let espera = 2000; r.status === 429 && espera <= 32000; espera *= 2) {
    await new Promise((ok) => setTimeout(ok, espera));
    r = await pedir();
  }
  if (r.status >= 200 && r.status < 300) return r.json as T;
  const mensagem = `Cora ${r.status}: ${JSON.stringify(r.json)}`.slice(0, 500);
  if (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429) throw new RecusaDaCora(mensagem);
  throw new Error(mensagem);
}

/** `chave` fixa por cobrança: se a resposta se perder no caminho, repetir devolve o mesmo boleto. */
export const criarBoleto = (pedido: CoraInvoiceRequest, chave: string) =>
  chamar<CoraInvoiceResponse>("POST", "/v2/invoices/", pedido, chave);

export const consultarBoleto = (id: string) =>
  chamar<CoraInvoiceResponse>("GET", `/v2/invoices/${encodeURIComponent(id)}`);

export const cancelarBoleto = (id: string) => chamar<unknown>("DELETE", `/v2/invoices/${encodeURIComponent(id)}`);
