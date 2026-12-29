import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import { decifrar } from "@/lib/segredo";
import { enderecoRtmp } from "@/lib/video";
import type { Camera } from "@/lib/types";
import { AoVivo } from "@/components/ao-vivo";
import { BotaoAcao } from "@/components/formulario";
import { Voltar } from "@/components/navegar";
import { Cartao, classeBotao, Etiqueta, Titulo } from "@/components/ui";
import { alternarCamera, trocarChave } from "../actions";

const quando = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function CameraPage({ params }: { params: { id: string } }) {
  await exigirUsuario("gerenciarCameras");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [c] = await sql<(Camera & { local: string; dono: string | null })[]>`
    select c.*, l.nome as local, d.nome as dono from cameras c join locais l on l.id = c.local_id
    left join clientes d on d.id = c.dono_cliente_id where c.id = ${params.id}`;
  if (!c) notFound();
  const acessos = await sql<{ nome: string; tipo: string; em: Date; trecho_em: Date | null }[]>`
    select u.nome, a.tipo, a.em, a.trecho_em from acessos_video a join usuarios u on u.id = a.usuario_id
    where a.camera_id = ${c.id} order by a.em desc limit 15`;

  return (
    <>
      <Voltar href="/cameras">Câmeras</Voltar>
      <Titulo
        acao={
          <div className="flex gap-2">
            {c.ativa && (
              <Link href={`/ao-vivo/${c.id}`} className={classeBotao("secundario")}>
                Gravações
              </Link>
            )}
            <Link href={`/cameras/${c.id}/editar`} className={classeBotao()}>
              Alterar
            </Link>
          </div>
        }
      >
        {c.nome}
      </Titulo>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {c.ativa && <AoVivo id={c.id} nome={c.nome} online={c.online} />}
          <Cartao className="flex flex-col gap-2 text-sm">
            <div className="flex flex-wrap gap-2">
              {c.ativa ? <Etiqueta cor={c.online ? "verde" : "vermelho"}>{c.online ? "No ar" : "Fora do ar"}</Etiqueta> : <Etiqueta cor="cinza">Desativada</Etiqueta>}
              {c.visibilidade === "privada" && <Etiqueta cor="amarelo">Privada</Etiqueta>}
              {c.online_mudou_em && <span className="text-stone-500">desde {quando(c.online_mudou_em)}</span>}
            </div>
            <div>{c.local}</div>
            <div>Equipamento: {c.dono ?? "nosso"}</div>
            <div>{c.gravar ? `Grava 24 horas, guarda ${c.dias_gravacao} dias` : "Não grava"}</div>
            {c.observacoes && <p className="whitespace-pre-line text-stone-600">{c.observacoes}</p>}
            <BotaoAcao
              acao={alternarCamera.bind(null, c.id)}
              variante={c.ativa ? "perigo" : "secundario"}
              confirmar={c.ativa ? "Desativar? Ela para de gravar e some para todos os assinantes. O que já foi gravado se apaga no prazo normal." : undefined}
              className="mt-1"
            >
              {c.ativa ? "Desativar câmera" : "Reativar câmera"}
            </BotaoAcao>
          </Cartao>
        </div>
        <div className="flex flex-col gap-4">
          {c.modo === "envio" && c.chave_cifrada && (
            <Cartao className="flex flex-col gap-2 text-sm">
              <h2 className="font-semibold">Configurar na câmera</h2>
              <p className="text-stone-600">No menu de rede da câmera, abra RTMP, ligue e cole este endereço:</p>
              <code className="select-all break-all rounded-lg bg-stone-100 p-3 text-xs">
                {`${enderecoRtmp()}/${c.codigo}?user=camera&pass=${decifrar(c.chave_cifrada)}`}
              </code>
              <p className="text-xs text-stone-500">Quem tem este endereço consegue mandar vídeo no lugar da câmera. Use H.264, com um quadro-chave (I-frame) por segundo.</p>
              <BotaoAcao acao={trocarChave.bind(null, c.id)} confirmar="Trocar a chave? A câmera precisa receber o endereço novo.">
                Trocar chave
              </BotaoAcao>
            </Cartao>
          )}
          <Cartao className="text-sm">
            <h2 className="mb-2 font-semibold">Quem assistiu</h2>
            {acessos.length === 0 ? (
              <p className="text-stone-500">Ninguém ainda.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {acessos.map((a, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate">
                      {a.nome}
                      <span className="text-stone-500">{a.trecho_em ? ` · gravação de ${quando(a.trecho_em)}` : " · ao vivo"}</span>
                    </span>
                    <span className="shrink-0 text-stone-500">{quando(a.em)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}
