"use client";

import { useState } from "react";
import type { Cliente } from "@/lib/types";
import { mascaraDocumento, mascaraTelefone } from "@/lib/utils";
import { Passo } from "@/components/assistente";
import { AreaTexto, Campo, Rotulo } from "@/components/ui";

export function CamposCliente({ cliente }: { cliente?: Cliente }) {
  const [documento, setDocumento] = useState(mascaraDocumento(cliente?.documento ?? ""));
  const [telefone, setTelefone] = useState(mascaraTelefone(cliente?.telefone ?? ""));
  return (
    <>
      <Passo titulo="Quem é">
        <Rotulo texto="Nome ou empresa">
          <Campo name="nome" defaultValue={cliente?.nome} required />
        </Rotulo>
      </Passo>
      <Passo titulo="Documento" dica="Sem CPF ou CNPJ não dá para emitir boleto.">
        <Rotulo texto="CPF ou CNPJ">
          <Campo name="documento" inputMode="numeric" voz={false} value={documento} onChange={(e) => setDocumento(mascaraDocumento(e.target.value))} />
        </Rotulo>
      </Passo>
      <Passo titulo="Contato">
        <Rotulo texto="Telefone (opcional)">
          <Campo name="telefone" type="tel" value={telefone} onChange={(e) => setTelefone(mascaraTelefone(e.target.value))} />
        </Rotulo>
        <Rotulo texto="Email (opcional)">
          <Campo name="email" type="email" autoCapitalize="none" defaultValue={cliente?.email ?? ""} />
        </Rotulo>
        <Rotulo texto="Endereço (opcional)">
          <Campo name="endereco" defaultValue={cliente?.endereco ?? ""} />
        </Rotulo>
      </Passo>
      <Passo titulo="Pagamento" dica="Passada a tolerância, o acesso às câmeras é suspenso sozinho e volta quando o pagamento entra.">
        <Rotulo texto="Dia do vencimento (1 a 28)">
          <Campo name="dia_vencimento" type="number" inputMode="numeric" min={1} max={28} defaultValue={cliente?.dia_vencimento ?? 10} required />
        </Rotulo>
        <Rotulo texto="Dias de tolerância">
          <Campo name="dias_tolerancia" type="number" inputMode="numeric" min={0} max={60} defaultValue={cliente?.dias_tolerancia ?? 5} required />
        </Rotulo>
      </Passo>
      <Passo titulo="Observações">
        <Rotulo texto="Observações (opcional)">
          <AreaTexto name="observacoes" defaultValue={cliente?.observacoes ?? ""} />
        </Rotulo>
      </Passo>
    </>
  );
}
