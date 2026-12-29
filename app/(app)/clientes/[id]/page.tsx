import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { camerasDaAssinatura } from "@/lib/assinaturas";
import { coraConfigurada } from "@/lib/cora/client";
import { sql } from "@/lib/db";
import type { Assinatura, Cliente, Mensalidade, Usuario } from "@/lib/types";
import { formatarData, formatarDinheiro, mascaraDocumento } from "@/lib/utils";
import { BotaoResultado } from "@/components/botao-resultado";
import { EscolhaDeCameras } from "@/components/escolha-de-cameras";
import { BotaoAcao } from "@/components/formulario";
import { LinhaMensalidade } from "@/components/mensalidade";
import { Voltar } from "@/components/navegar";
import { Aviso, Cartao, classeBotao, Etiqueta, Titulo } from "@/components/ui";
import { gerarAgora } from "../../cobranca/actions";
import { AcoesMensalidade } from "../../cobranca/acoes-mensalidade";
import { TrocarSenha } from "../../usuarios/acesso-usuario";
import {
  alternarAcesso,
  alternarBloqueio,
  alternarCliente,
  criarAcesso,
  encerrarAssinatura,
  mexerNaCamera,
  trocarSenhaDoCliente,
} from "../actions";
import { NovoAcesso } from "./acesso-cliente";

export default async function ClientePage({ params }: { params: { id: string } }) {
  await exigirUsuario("gerenciarClientes");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [c] = await sql<Cliente[]>`select * from v_clientes where id = ${params.id}`;
  if (!c) notFound();
  const [assinaturas, acessos, mensalidades] = await Promise.all([
    sql<(Assinatura & { local: string })[]>`
      select a.*, l.nome as local from assinaturas a join locais l on l.id = a.local_id
      where a.cliente_id = ${c.id} and a.ativa order by l.nome`,
    sql<Usuario[]>`select id, nome, email, papel, ativo, cliente_id from usuarios where cliente_id = ${c.id} order by nome`,
    sql<Mensalidade[]>`select * from mensalidades where cliente_id = ${c.id} order by competencia desc, criado_em desc limit 12`,
  ]);
  const listas = await Promise.all(assinaturas.map((a) => camerasDaAssinatura(a.id)));
  const cora = coraConfigurada();

  return (
    <>
      <Voltar href="/clientes">Clientes</Voltar>
      <Titulo
        acao={
          <Link href={`/clientes/${c.id}/editar`} className={classeBotao("secundario")}>
            Alterar dados
          </Link>
        }
      >
        {c.nome}
      </Titulo>
      {c.suspenso && (
        <div className="mb-4">
          <Aviso>
            {!c.ativo
              ? "Cliente desativado: sem acesso e sem cobrança."
              : c.bloqueado
                ? "Acesso suspenso pela equipe."
                : `Acesso suspenso por atraso: mensalidade vencida desde ${formatarData(c.vencida_desde)}.`}
          </Aviso>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Cartao>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Assinaturas</h2>
              {c.ativo && (
                <Link href={`/clientes/${c.id}/assinatura`} className={classeBotao()}>
                  Nova assinatura
                </Link>
              )}
            </div>
            {assinaturas.length === 0 && <p className="text-sm text-stone-500">Nenhuma assinatura ativa.</p>}
            <div className="flex flex-col divide-y divide-stone-200">
              {assinaturas.map((a, n) => {
                const usadas = listas[n].filter((x) => x.escolhida_em).length;
                return (
                  <div key={a.id} className="py-3 text-sm first:pt-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{a.local}</span>
                      <span className="font-semibold">{formatarDinheiro(a.valor_mensal)} por mês</span>
                    </div>
                    <div className="text-stone-600">
                      {usadas} de {a.quantidade} câmeras escolhidas · {a.dias_gravacao ? `gravação de ${a.dias_gravacao} dias` : "só ao vivo"} · desde{" "}
                      {formatarData(a.inicio)}
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer py-1 text-marca-700">Ver câmeras</summary>
                      <EscolhaDeCameras
                        acao={mexerNaCamera.bind(null, c.id, a.id)}
                        itens={listas[n].map((x) => ({
                          id: x.id,
                          nome: x.nome,
                          escolhida: !!x.escolhida_em,
                          detalhe: x.disponivel ? undefined : "Saiu da oferta deste local",
                          podeMexer: !!x.escolhida_em || usadas < a.quantidade,
                        }))}
                      />
                    </details>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Link href={`/clientes/${c.id}/assinatura?alterar=${a.id}`} className={classeBotao("secundario")}>
                        Alterar
                      </Link>
                      <BotaoAcao
                        acao={encerrarAssinatura.bind(null, c.id, a.id)}
                        variante="fantasma"
                        confirmar={`Encerrar a assinatura de ${a.local}? O cliente perde o acesso na hora. Mensalidades já geradas continuam.`}
                      >
                        Encerrar
                      </BotaoAcao>
                    </div>
                  </div>
                );
              })}
            </div>
          </Cartao>

          <Cartao className="p-0">
            <div className="flex flex-wrap items-start justify-between gap-2 p-4 pb-2">
              <h2 className="font-semibold">Mensalidades</h2>
              {assinaturas.length > 0 && c.ativo && <BotaoResultado acao={gerarAgora.bind(null, c.id)}>Gerar a próxima agora</BotaoResultado>}
            </div>
            {mensalidades.length === 0 && <p className="px-4 pb-4 text-sm text-stone-500">Nenhuma ainda.</p>}
            <ul className="divide-y divide-stone-100">
              {mensalidades.map((m) => (
                <LinhaMensalidade key={m.id} m={m}>
                  <AcoesMensalidade m={m} cora={cora} />
                </LinhaMensalidade>
              ))}
            </ul>
          </Cartao>
        </div>

        <div className="flex flex-col gap-4">
          <Cartao className="flex flex-col gap-1 text-sm">
            <h2 className="mb-1 font-semibold">Dados</h2>
            <div>{c.documento ? mascaraDocumento(c.documento) : <span className="text-amber-800">Sem CPF ou CNPJ: não sai boleto</span>}</div>
            {c.telefone && <div>{c.telefone}</div>}
            {c.email && <div>{c.email}</div>}
            {c.endereco && <div>{c.endereco}</div>}
            <div>
              Vence todo dia {c.dia_vencimento}, com {c.dias_tolerancia} dias de tolerância
            </div>
            {c.observacoes && <p className="whitespace-pre-line text-stone-600">{c.observacoes}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {c.ativo && (
                <BotaoAcao acao={alternarBloqueio.bind(null, c.id)} confirmar={c.bloqueado ? undefined : `Suspender o acesso de ${c.nome} às câmeras?`}>
                  {c.bloqueado ? "Liberar acesso" : "Suspender acesso"}
                </BotaoAcao>
              )}
              <BotaoAcao
                acao={alternarCliente.bind(null, c.id)}
                variante="fantasma"
                confirmar={c.ativo ? `Desativar ${c.nome}? Perde o acesso e deixa de ser cobrado.` : undefined}
              >
                {c.ativo ? "Desativar cliente" : "Reativar cliente"}
              </BotaoAcao>
            </div>
          </Cartao>

          <Cartao>
            <h2 className="mb-2 font-semibold">Acesso ao sistema</h2>
            <ul className="mb-3 divide-y divide-stone-100 text-sm">
              {acessos.map((u) => (
                <li key={u.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium">{u.nome}</div>
                      <div className="truncate text-xs text-stone-500">{u.email}</div>
                    </div>
                    {!u.ativo && <Etiqueta cor="cinza">Desativado</Etiqueta>}
                  </div>
                  <details>
                    <summary className="cursor-pointer py-1 text-marca-700">Senha e acesso</summary>
                    <div className="mt-2 flex flex-col gap-3">
                      <TrocarSenha acao={trocarSenhaDoCliente.bind(null, u.id)} />
                      <BotaoAcao acao={alternarAcesso.bind(null, c.id, u.id)}>{u.ativo ? "Desativar acesso" : "Reativar acesso"}</BotaoAcao>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <NovoAcesso acao={criarAcesso.bind(null, c.id)} nome={c.nome} email={acessos.length ? "" : (c.email ?? "")} />
          </Cartao>
        </div>
      </div>
    </>
  );
}
