import Link from "next/link";
import { Plus } from "lucide-react";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import { cn } from "@/lib/utils";
import { Voltar } from "@/components/navegar";
import { Cartao, classeBotao, Etiqueta, Titulo } from "@/components/ui";

export default async function CamerasPage() {
  await exigirUsuario("gerenciarCameras");
  const cameras = await sql<
    { id: string; nome: string; local: string; ativa: boolean; online: boolean; gravar: boolean; dias_gravacao: number; visibilidade: string; dono: string | null; assinantes: number }[]
  >`
    select c.id, c.nome, l.nome as local, c.ativa, c.online, c.gravar, c.dias_gravacao, c.visibilidade, d.nome as dono,
      (select count(*) from assinatura_cameras ac join assinaturas a on a.id = ac.assinatura_id and a.ativa where ac.camera_id = c.id)::int as assinantes
    from cameras c join locais l on l.id = c.local_id left join clientes d on d.id = c.dono_cliente_id
    order by c.ativa desc, l.nome, c.nome`;
  const [{ locais }] = await sql<{ locais: number }[]>`select count(*)::int as locais from locais where ativo`;

  return (
    <>
      <Voltar href="/">Painel</Voltar>
      <Titulo
        acao={
          locais > 0 && (
            <Link href="/cameras/nova" className={classeBotao()}>
              <Plus className="h-4 w-4" />
              Nova câmera
            </Link>
          )
        }
      >
        Câmeras
      </Titulo>
      {cameras.length === 0 ? (
        <Cartao className="flex flex-col items-start gap-3 text-sm text-stone-600">
          {locais ? "Nenhuma câmera cadastrada." : "Antes da primeira câmera, cadastre o local onde ela fica."}
          {!locais && (
            <Link href="/locais" className={classeBotao()}>
              Cadastrar local
            </Link>
          )}
        </Cartao>
      ) : (
        <Cartao className="p-0">
          <ul className="divide-y divide-stone-100">
            {cameras.map((c) => (
              <li key={c.id}>
                <Link href={`/cameras/${c.id}`} className={cn("flex flex-wrap items-center gap-2 px-4 py-3 hover:bg-stone-50", !c.ativa && "opacity-60")}>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{c.nome}</div>
                    <div className="text-xs text-stone-500">
                      {[c.local, c.gravar ? `grava ${c.dias_gravacao} dias` : "não grava", `${c.assinantes} assinante${c.assinantes === 1 ? "" : "s"}`, c.dono && `de ${c.dono}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  {c.visibilidade === "privada" && <Etiqueta cor="amarelo">Privada</Etiqueta>}
                  {c.ativa ? <Etiqueta cor={c.online ? "verde" : "vermelho"}>{c.online ? "No ar" : "Fora do ar"}</Etiqueta> : <Etiqueta cor="cinza">Desativada</Etiqueta>}
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  );
}
