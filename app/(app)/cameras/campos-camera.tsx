"use client";

import { useState } from "react";
import type { Camera } from "@/lib/types";
import { Escolha, Passo } from "@/components/assistente";
import { EscolherUm } from "@/components/escolher";
import { AreaTexto, Campo, Rotulo, Selecao } from "@/components/ui";

export function CamposCamera({
  camera,
  locais,
  clientes,
}: {
  camera?: Omit<Camera, "rtsp_cifrado" | "chave_cifrada"> & { temRtsp: boolean };
  locais: { id: string; nome: string }[];
  clientes: { id: string; nome: string }[];
}) {
  const [modo, setModo] = useState<"busca" | "envio">(camera?.modo ?? "busca");
  const [dono, setDono] = useState(camera?.dono_cliente_id ?? "");
  const [gravar, setGravar] = useState<"sim" | "nao">(camera && !camera.gravar ? "nao" : "sim");

  return (
    <>
      <Passo titulo="Que câmera é">
        <Rotulo texto="Nome da câmera">
          <Campo name="nome" defaultValue={camera?.nome} placeholder="Ex.: Esquina da padaria" required />
        </Rotulo>
      </Passo>
      <Passo titulo="Local">
        <EscolherUm
          name="local_id"
          rotulo="Onde ela está"
          opcoes={locais.map((l) => ({ valor: l.id, texto: l.nome }))}
          inicial={camera?.local_id}
          obrigatorio
          mensagem="Escolha o local."
        />
      </Passo>
      <Passo titulo="Como o vídeo chega">
        <Escolha
          name="modo"
          rotulo="Conexão"
          valor={modo}
          aoMudar={setModo}
          opcoes={[
            { valor: "busca", texto: "Nós buscamos (RTSP)", detalhe: "Câmera ou DVR na nossa rede, que o servidor alcança." },
            { valor: "envio", texto: "A câmera envia (RTMP)", detalhe: "Câmera em outra internet. Não precisa abrir porta lá." },
          ]}
        />
      </Passo>
      {modo === "busca" && (
        <Passo
          titulo="Endereço da câmera"
          dica={
            camera?.temRtsp
              ? "Deixe em branco para manter o endereço já guardado."
              : "Leva o usuário e a senha da câmera; fica guardado cifrado."
          }
        >
          <Rotulo texto="Endereço RTSP">
            <Campo
              name="rtsp"
              voz={false}
              data-texto={camera?.temRtsp ? "Mantido, ou o novo que foi digitado" : undefined}
              placeholder="rtsp://usuario:senha@10.0.0.20:554/..."
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              required={!camera?.temRtsp}
            />
          </Rotulo>
          <p className="text-xs text-stone-500">
            Intelbras: /cam/realmonitor?channel=1&amp;subtype=0. Hikvision: /Streaming/Channels/101. Em DVR, troque o número do canal.
          </p>
        </Passo>
      )}
      <Passo titulo="De quem é" dica="A câmera de um cliente pode ficar só para ele ou também entrar na oferta do local.">
        <Rotulo texto="Dono do equipamento">
          <Selecao name="dono_cliente_id" value={dono} onChange={(e) => setDono(e.target.value)}>
            <option value="">Nossa</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Selecao>
        </Rotulo>
      </Passo>
      {dono && (
        <Passo titulo="Quem pode assinar">
          <Escolha
            name="visibilidade"
            rotulo="Quem pode escolher esta câmera"
            inicial={camera?.dono_cliente_id ? camera.visibilidade : "privada"}
            opcoes={[
              { valor: "privada", texto: "Só o dono", detalhe: "Nenhum outro cliente vê que ela existe." },
              { valor: "assinantes", texto: "Assinantes do local", detalhe: "Só com autorização do dono." },
            ]}
          />
        </Passo>
      )}
      <Passo titulo="Gravação">
        <Escolha
          name="gravar"
          rotulo="Gravar"
          valor={gravar}
          aoMudar={setGravar}
          opcoes={[
            { valor: "sim", texto: "Sim, 24 horas" },
            { valor: "nao", texto: "Não, só ao vivo" },
          ]}
        />
        <Rotulo texto="Guardar por quantos dias" className={gravar === "nao" ? "hidden" : undefined}>
          <Campo name="dias_gravacao" type="number" inputMode="numeric" min={1} max={365} defaultValue={camera?.dias_gravacao ?? 7} required />
        </Rotulo>
        {gravar === "sim" && (
          <p className="text-xs text-stone-500">Conta de espaço: a 2 Mbps são uns 21 GB por dia para cada câmera. Diminuir os dias apaga o que passar do prazo.</p>
        )}
      </Passo>
      <Passo titulo="Observações">
        <Rotulo texto="Observações (opcional)">
          <AreaTexto name="observacoes" defaultValue={camera?.observacoes ?? ""} />
        </Rotulo>
      </Passo>
    </>
  );
}
