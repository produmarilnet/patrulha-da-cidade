"use server";

import { redirect } from "next/navigation";
import { abrirSessao, anotarTentativa, conferirLogin, fecharSessao, podeTentarLogin } from "@/lib/auth";
import type { Resultado } from "@/lib/resultado";

/** Só caminho do próprio site: "//outro.com" levaria a pessoa para fora depois do login. */
function destinoSeguro(volta: FormDataEntryValue | null): string {
  return typeof volta === "string" && /^\/(?![/\\])/.test(volta) ? volta : "/";
}

export async function entrar(_: Resultado, dados: FormData): Promise<Resultado> {
  const email = String(dados.get("email") ?? "");
  const senha = String(dados.get("senha") ?? "");
  if (!(await podeTentarLogin(email))) {
    return { ok: false, erro: "Muitas tentativas com senha errada. Espere 15 minutos e tente de novo." };
  }
  const usuario = await conferirLogin(email, senha);
  await anotarTentativa(email, Boolean(usuario));
  if (!usuario) return { ok: false, erro: "Email ou senha não conferem." };
  await abrirSessao(usuario.id);
  redirect(destinoSeguro(dados.get("volta")));
}

export async function sair() {
  await fecharSessao();
  redirect("/login");
}
