"use client";

import { useState } from "react";
import type { Assinatura } from "@/lib/types";
import { cameras, dinheiroParaCampo, formatarDinheiro } from "@/lib/utils";
import { Passo } from "@/components/assistente";
import { EscolherUm } from "@/components/escolher";
import { Campo, Rotulo } from "@/components/ui";

type LocalOferta = { id: string; nome: string; preco_camera: number; cameras: number };

export function CamposAssinatura({ locais, assinatura, hoje }: { locais: LocalOferta[]; assinatura?: Assinatura; hoje: string }) {
  const [local, setLocal] = useState(assinatura?.local_id ?? "");
  const [quantidade, setQuantidade] = useState(String(assinatura?.quantidade ?? 1));
  const oferta = locais.find((l) => l.id === local);
  const n = Number(quantidade) || 0;
  const mudou = !assinatura || local !== assinatura.local_id || n !== assinatura.quantidade;
  const sugerido = mudou ? (oferta?.preco_camera ?? 0) * n : assinatura.valor_mensal;

  return (
    <>
      <Passo titulo="Local">
        <EscolherUm
          name="local_id"
          rotulo="Onde ele vai ver"
          opcoes={locais.map((l) => ({ valor: l.id, texto: l.nome, detalhe: `${cameras(l.cameras)} · ${formatarDinheiro(l.preco_camera)} cada` }))}
          inicial={assinatura?.local_id}
          obrigatorio
          mensagem="Escolha o local."
          aoMudar={setLocal}
        />
      </Passo>
      <Passo titulo="Quantas câmeras" dica="O cliente escolhe quais, até esta quantidade.">
        <Rotulo texto="Quantidade">
          <Campo name="quantidade" type="number" inputMode="numeric" min={1} max={500} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
        </Rotulo>
        {oferta && n > oferta.cameras && (
          <p className="text-xs text-amber-800">Hoje só há {cameras(oferta.cameras)} para ele escolher em {oferta.nome}.</p>
        )}
      </Passo>
      <Passo titulo="Valor" dica={oferta && oferta.preco_camera > 0 ? `Sugestão: ${n} × ${formatarDinheiro(oferta.preco_camera)}. Pode mudar.` : undefined}>
        <Rotulo texto="Valor por mês (R$)">
          <Campo key={`${local}-${n}`} name="valor_mensal" inputMode="decimal" defaultValue={dinheiroParaCampo(sugerido)} />
        </Rotulo>
      </Passo>
      <Passo titulo="Gravações" dica="Zero mostra só o ao vivo. O limite também depende de quanto cada câmera guarda.">
        <Rotulo texto="Quantos dias para trás ele pode ver">
          <Campo name="dias_gravacao" type="number" inputMode="numeric" min={0} max={365} defaultValue={assinatura?.dias_gravacao ?? 7} required />
        </Rotulo>
      </Passo>
      <Passo titulo="Início" dica="A primeira cobrança é no primeiro vencimento a partir desta data.">
        <Rotulo texto="Começa em">
          <Campo name="inicio" type="date" defaultValue={assinatura?.inicio ?? hoje} required />
        </Rotulo>
      </Passo>
    </>
  );
}
