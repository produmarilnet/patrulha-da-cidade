import { exigirUsuario } from "@/lib/auth";
import { Assistente } from "@/components/assistente";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";
import { salvarCliente } from "../actions";
import { CamposCliente } from "../campos-cliente";

export default async function NovoClientePage() {
  await exigirUsuario("gerenciarClientes");
  return (
    <>
      <Voltar href="/clientes">Clientes</Voltar>
      <Titulo>Novo cliente</Titulo>
      <Cartao className="max-w-xl">
        <Assistente acao={salvarCliente.bind(null, null)} textoBotao="Cadastrar cliente">
          <CamposCliente />
        </Assistente>
      </Cartao>
    </>
  );
}
