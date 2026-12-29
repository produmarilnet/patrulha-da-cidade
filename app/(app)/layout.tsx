import { exigirUsuario } from "@/lib/auth";
import { pode } from "@/lib/permissoes";
import { NOME_PAPEL } from "@/lib/types";
import { MenuLateral, type GrupoMenu } from "@/components/menu";
import { AvisoDeVersaoNova } from "@/components/atualizacao";
import { sair } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const p = usuario.papel;
  const grupos: GrupoMenu[] = [];

  if (p === "cliente") {
    grupos.push({
      itens: [
        { href: "/ao-vivo", texto: "Minhas câmeras", icone: "aoVivo" },
        { href: "/escolher", texto: "Escolher câmeras", icone: "escolher" },
        { href: "/faturas", texto: "Mensalidades", icone: "cobranca" },
      ],
    });
  } else {
    const inicio: GrupoMenu = { itens: [{ href: "/", texto: "Painel", icone: "painel" }] };
    if (pode(p, "verTodasCameras")) inicio.itens.push({ href: "/ao-vivo", texto: "Ao vivo", icone: "aoVivo" });
    grupos.push(inicio);
    if (pode(p, "gerenciarCameras")) {
      grupos.push({
        titulo: "Vigilância",
        itens: [
          { href: "/cameras", texto: "Câmeras", icone: "cameras" },
          { href: "/locais", texto: "Locais", icone: "locais" },
        ],
      });
    }
    if (pode(p, "gerenciarClientes")) {
      grupos.push({
        titulo: "Assinantes",
        itens: [
          { href: "/clientes", texto: "Clientes", icone: "clientes" },
          { href: "/cobranca", texto: "Cobrança", icone: "cobranca" },
        ],
      });
    }
  }

  const conta: GrupoMenu = { titulo: "Conta", itens: [] };
  if (pode(p, "gerenciarUsuarios")) conta.itens.push({ href: "/usuarios", texto: "Equipe", icone: "usuarios" });
  conta.itens.push({ href: "/minha-conta", texto: "Minha conta", icone: "minhaConta" });
  grupos.push(conta);

  return (
    <div className="min-h-screen">
      <MenuLateral grupos={grupos} nomeUsuario={usuario.nome} papel={NOME_PAPEL[p]} sair={sair} />
      <main className="p-4 lg:ml-64 lg:p-8 print:ml-0 print:p-0">
        <div className="mx-auto max-w-5xl print:max-w-none">{children}</div>
      </main>
      <AvisoDeVersaoNova />
    </div>
  );
}
