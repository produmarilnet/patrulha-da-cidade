import type { Mensalidade } from "@/lib/types";
import { dinheiroParaCampo, hoje } from "@/lib/utils";
import { Assistente, Escolha, Passo } from "@/components/assistente";
import { BotaoResultado } from "@/components/botao-resultado";
import { Campo, Rotulo } from "@/components/ui";
import { cancelarMensalidade, conferirAgora, darBaixa, emitirAgora } from "./actions";

/** O que a equipe faz com uma mensalidade aberta. */
export function AcoesMensalidade({ m, cora }: { m: Mensalidade; cora: boolean }) {
  if (m.situacao !== "aberta") return null;
  return (
    <div className="flex flex-col gap-2">
      {m.cora_erro && <p className="text-xs text-red-700">{m.cora_erro}</p>}
      <details>
        <summary className="cursor-pointer text-marca-700">Receber, boleto ou cancelar</summary>
        <div className="mt-3 flex flex-col gap-4 rounded-lg bg-stone-50 p-3">
          <div className="flex flex-wrap gap-2">
            {cora && !m.cora_id && <BotaoResultado acao={emitirAgora.bind(null, m.id)}>Emitir boleto</BotaoResultado>}
            {cora && m.cora_id && <BotaoResultado acao={conferirAgora.bind(null, m.id)}>Conferir pagamento na Cora</BotaoResultado>}
            <BotaoResultado
              acao={cancelarMensalidade.bind(null, m.id)}
              variante="fantasma"
              confirmar={`Cancelar esta mensalidade?${m.cora_id ? " O boleto também é cancelado na Cora." : ""}`}
            >
              Cancelar mensalidade
            </BotaoResultado>
          </div>
          <Assistente acao={darBaixa.bind(null, m.id)} textoBotao="Dar baixa">
            <Passo titulo="Como foi pago" dica={m.cora_id ? "Só para quem pagou por fora: o boleto é cancelado na Cora." : undefined}>
              <Escolha
                name="forma"
                rotulo="Forma"
                opcoes={(["Pix", "Dinheiro", "Cartão", "Transferência"] as const).map((f) => ({ valor: f, texto: f }))}
              />
            </Passo>
            <Passo titulo="Quanto e quando">
              <Rotulo texto="Valor recebido (R$)">
                <Campo name="valor_pago" inputMode="decimal" defaultValue={dinheiroParaCampo(m.valor)} required />
              </Rotulo>
              <Rotulo texto="Data do pagamento">
                <Campo name="paga_em" type="date" defaultValue={hoje()} max={hoje()} required />
              </Rotulo>
            </Passo>
          </Assistente>
        </div>
      </details>
    </div>
  );
}
