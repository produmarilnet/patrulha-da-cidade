import Link from "next/link";
import { redirect } from "next/navigation";
import { Cctv, MapPin, MonitorPlay, ReceiptText, Users, UsersRound, type LucideIcon } from "lucide-react";
import { exigirUsuario } from "@/lib/auth";
import { sql } from "@/lib/db";
import { pode, type Permissao } from "@/lib/permissoes";
import { discoDoVideo, videoConfigurado } from "@/lib/video";
import { formatarDinheiro, formatarNumero } from "@/lib/utils";
import { Aviso, Cartao, Titulo } from "@/components/ui";

const MODULOS: { href: string; nome: string; icone: LucideIcon; permissao: Permissao }[] = [
  { href: "/ao-vivo", nome: "Ao vivo", icone: MonitorPlay, permissao: "verTodasCameras" },
  { href: "/cameras", nome: "Câmeras", icone: Cctv, permissao: "gerenciarCameras" },
  { href: "/locais", nome: "Locais", icone: MapPin, permissao: "gerenciarCameras" },
  { href: "/clientes", nome: "Clientes", icone: UsersRound, permissao: "gerenciarClientes" },
  { href: "/cobranca", nome: "Cobrança", icone: ReceiptText, permissao: "cobrar" },
  { href: "/usuarios", nome: "Equipe", icone: Users, permissao: "gerenciarUsuarios" },
];

export default async function PainelPage({ searchParams }: { searchParams: { "sem-permissao"?: string } }) {
  const eu = await exigirUsuario();
  if (eu.papel === "cliente") redirect("/ao-vivo");
  const cuida = pode(eu.papel, "gerenciarCameras");
  const cobra = pode(eu.papel, "cobrar");

  const [[n], foraDoAr, disco] = await Promise.all([
    sql<{ ativas: number; no_ar: number; clientes: number; suspensos: number; mensal: number; vencido: number }[]>`
      select
        (select count(*) from cameras where ativa)::int as ativas,
        (select count(*) from cameras where ativa and online)::int as no_ar,
        (select count(*) from v_clientes where ativo and assinaturas > 0)::int as clientes,
        (select count(*) from v_clientes where ativo and suspenso)::int as suspensos,
        coalesce((select sum(valor_mensal) from v_clientes where ativo), 0) as mensal,
        coalesce((select sum(valor) from mensalidades where situacao = 'aberta'
          and vencimento < (now() at time zone 'America/Sao_Paulo')::date), 0) as vencido`,
    cuida
      ? sql<{ id: string; nome: string; local: string }[]>`
          select c.id, c.nome, l.nome as local from cameras c join locais l on l.id = c.local_id
          where c.ativa and not c.online order by l.nome, c.nome limit 20`
      : [],
    cuida && videoConfigurado() ? discoDoVideo() : null,
  ]);
  const usado = disco ? 1 - disco.livre / disco.total : 0;

  return (
    <>
      <Titulo>Painel</Titulo>
      {searchParams["sem-permissao"] && (
        <div className="mb-4">
          <Aviso>Você não tem permissão para abrir aquela tela.</Aviso>
        </div>
      )}
      {cuida && !videoConfigurado() && (
        <div className="mb-4">
          <Aviso>O servidor de vídeo ainda não foi ligado ao sistema. Dá para cadastrar tudo, mas sem imagem.</Aviso>
        </div>
      )}
      {cuida && videoConfigurado() && !disco && (
        <div className="mb-4">
          <Aviso>O servidor de vídeo não está respondendo.</Aviso>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero titulo="Câmeras no ar" valor={`${n.no_ar} de ${n.ativas}`} alerta={n.no_ar < n.ativas} />
        {disco && (
          <Numero
            titulo="Disco das gravações"
            valor={`${formatarNumero(usado * 100, 0)}% usado`}
            detalhe={`${formatarNumero(disco.livre / 1e12, 2)} TB livres`}
            alerta={usado > 0.85}
          />
        )}
        {cobra && <Numero titulo="Assinantes" valor={String(n.clientes)} detalhe={n.suspensos ? `${n.suspensos} suspensos` : undefined} />}
        {cobra && <Numero titulo="Mensalidades por mês" valor={formatarDinheiro(n.mensal)} />}
        {cobra && <Numero titulo="Vencido" valor={formatarDinheiro(n.vencido)} alerta={n.vencido > 0} />}
      </div>

      <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
        {MODULOS.filter((m) => pode(eu.papel, m.permissao)).map((m) => (
          <Link key={m.href} href={m.href} className="flex flex-col items-center gap-2 rounded-xl border border-stone-200 bg-white p-4 text-center text-sm hover:bg-marca-50">
            <m.icone className="h-7 w-7 text-marca-600" />
            {m.nome}
          </Link>
        ))}
      </div>

      {foraDoAr.length > 0 && (
        <Cartao className="mt-6">
          <h2 className="mb-2 font-semibold">Câmeras fora do ar</h2>
          <ul className="divide-y divide-stone-100 text-sm">
            {foraDoAr.map((c) => (
              <li key={c.id}>
                <Link href={`/cameras/${c.id}`} className="flex justify-between gap-3 py-2 hover:text-marca-700">
                  <span>{c.nome}</span>
                  <span className="text-stone-500">{c.local}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  );
}

function Numero({ titulo, valor, detalhe, alerta }: { titulo: string; valor: string; detalhe?: string; alerta?: boolean }) {
  return (
    <Cartao>
      <div className="text-xs text-stone-500">{titulo}</div>
      <div className={alerta ? "text-lg font-semibold text-red-700" : "text-lg font-semibold"}>{valor}</div>
      {detalhe && <div className="text-xs text-stone-500">{detalhe}</div>}
    </Cartao>
  );
}
