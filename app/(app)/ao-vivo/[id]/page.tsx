import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { exigirUsuario } from "@/lib/auth";
import { camerasVisiveis } from "@/lib/direitos";
import { trechosGravados, videoConfigurado, type Trecho } from "@/lib/video";
import { dataLonga, hoje, somarDias } from "@/lib/utils";
import { AoVivo } from "@/components/ao-vivo";
import { Gravacoes } from "@/components/gravacoes";
import { dataDaUrl, Voltar } from "@/components/navegar";
import { Aviso, Cartao, Titulo } from "@/components/ui";

export default async function CameraPage({ params, searchParams }: { params: { id: string }; searchParams: { data?: string } }) {
  const eu = await exigirUsuario();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [camera] = await camerasVisiveis(eu, { id: params.id });
  if (!camera) notFound();

  const dia = hoje();
  const primeiro = somarDias(dia, -camera.dias);
  let data = dataDaUrl(searchParams.data, dia);
  if (data > dia) data = dia;
  if (data < primeiro) data = primeiro;

  let trechos: Trecho[] = [];
  let falhou = false;
  if (camera.dias > 0 && videoConfigurado()) {
    // Brasília não tem horário de verão: sempre -03:00.
    const comeco = Date.parse(`${data}T00:00:00-03:00`);
    const de = new Date(Math.max(comeco, Date.now() - camera.dias * 86400_000));
    try {
      trechos = await trechosGravados(camera.codigo, de, new Date(Math.min(comeco + 86400_000, Date.now())));
    } catch {
      falhou = true;
    }
  }
  const seta = "rounded-lg p-2 hover:bg-stone-100";

  return (
    <>
      <Voltar href="/ao-vivo">Câmeras</Voltar>
      <Titulo>{camera.nome}</Titulo>
      <p className="-mt-3 mb-4 text-sm text-stone-500">{camera.local}</p>
      <div className="mb-6">
        <AoVivo id={camera.id} nome={camera.nome} online={camera.online} abrirJa={camera.online} />
      </div>

      {camera.dias > 0 && (
        <Cartao>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Gravações</h2>
            <div className="flex items-center gap-1 text-sm">
              {data > primeiro && (
                <Link href={`?data=${somarDias(data, -1)}`} className={seta} aria-label="Dia anterior" scroll={false}>
                  <ChevronLeft className="h-5 w-5" />
                </Link>
              )}
              <span className="font-medium">{data === dia ? "Hoje" : dataLonga(data)}</span>
              {data < dia && (
                <Link href={`?data=${somarDias(data, 1)}`} className={seta} aria-label="Dia seguinte" scroll={false}>
                  <ChevronRight className="h-5 w-5" />
                </Link>
              )}
            </div>
          </div>
          {falhou ? (
            <Aviso>O servidor de vídeo não respondeu. Tente de novo em instantes.</Aviso>
          ) : trechos.length === 0 ? (
            <p className="text-sm text-stone-500">{camera.gravar ? "Nada gravado neste dia." : "Esta câmera não grava, só mostra ao vivo."}</p>
          ) : (
            <Gravacoes key={data} cameraId={camera.id} trechos={trechos} />
          )}
        </Cartao>
      )}
    </>
  );
}
