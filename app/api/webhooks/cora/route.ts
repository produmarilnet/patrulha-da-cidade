import { NextResponse, type NextRequest } from "next/server";
import { conferirBoleto } from "@/lib/cobranca";

export const dynamic = "force-dynamic";

/**
 * A Cora avisa que um boleto mudou. O aviso não tem assinatura (qualquer um
 * poderia mandar), então ele só diz QUAL boleto olhar: quem decide se foi pago
 * é a consulta com o certificado, em conferirBoleto. A conta é a mesma do
 * PRODUMAR, então chegam aqui avisos de boletos de lá — são ignorados.
 */
export async function POST(req: NextRequest) {
  const tipo = req.headers.get("webhook-event-type") ?? "";
  const id = req.headers.get("webhook-resource-id");
  if (!tipo.startsWith("invoice.") || !id) return NextResponse.json({ ok: true });
  try {
    await conferirBoleto(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[webhook cora]", id, (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 502 }); // a Cora tenta de novo
  }
}
