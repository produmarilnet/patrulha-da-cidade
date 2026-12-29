import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { Assistente } from "@/components/assistente";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";
import { salvarCamera } from "../actions";
import { CamposCamera } from "../campos-camera";
import { opcoesDaCamera } from "../dados";

export default async function NovaCameraPage() {
  await exigirUsuario("gerenciarCameras");
  const opcoes = await opcoesDaCamera();
  if (opcoes.locais.length === 0) redirect("/cameras");
  return (
    <>
      <Voltar href="/cameras">Câmeras</Voltar>
      <Titulo>Nova câmera</Titulo>
      <Cartao className="max-w-xl">
        <Assistente acao={salvarCamera.bind(null, null)} textoBotao="Cadastrar câmera">
          <CamposCamera {...opcoes} />
        </Assistente>
      </Cartao>
    </>
  );
}
