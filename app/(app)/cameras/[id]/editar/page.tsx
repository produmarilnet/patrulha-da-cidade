import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { Camera } from "@/lib/types";
import { Assistente } from "@/components/assistente";
import { Voltar } from "@/components/navegar";
import { Cartao, Titulo } from "@/components/ui";
import { salvarCamera } from "../../actions";
import { CamposCamera } from "../../campos-camera";
import { opcoesDaCamera } from "../../dados";

export default async function EditarCameraPage({ params }: { params: { id: string } }) {
  await exigirUsuario("gerenciarCameras");
  const [c] = await sql<(Camera & { local: string; dono: string | null })[]>`
    select c.*, l.nome as local, d.nome as dono from cameras c join locais l on l.id = c.local_id
    left join clientes d on d.id = c.dono_cliente_id where c.id = ${params.id}`;
  if (!c) notFound();
  const { rtsp_cifrado, chave_cifrada: _, local, dono, ...camera } = c; // nada cifrado vai para o navegador
  const { locais, clientes } = await opcoesDaCamera();
  // Local ou dono já desativado continua aparecendo para esta câmera.
  if (!locais.some((l) => l.id === c.local_id)) locais.push({ id: c.local_id, nome: local });
  if (c.dono_cliente_id && !clientes.some((d) => d.id === c.dono_cliente_id)) clientes.push({ id: c.dono_cliente_id, nome: dono! });
  return (
    <>
      <Voltar href={`/cameras/${c.id}`}>{c.nome}</Voltar>
      <Titulo>Alterar câmera</Titulo>
      <Cartao className="max-w-xl">
        <Assistente acao={salvarCamera.bind(null, c.id)} comecarNaConferencia>
          <CamposCamera camera={{ ...camera, temRtsp: !!rtsp_cifrado }} locais={locais} clientes={clientes} />
        </Assistente>
      </Cartao>
    </>
  );
}
