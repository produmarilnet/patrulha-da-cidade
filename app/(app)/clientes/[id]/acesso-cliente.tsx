"use client";

import { useEffect, useState } from "react";
import type { Resultado } from "@/lib/resultado";
import { Assistente, Passo } from "@/components/assistente";
import { DadosDeAcesso, gerarSenha, type Acesso } from "@/components/dados-de-acesso";
import { Botao, Campo, Rotulo } from "@/components/ui";

type Acao = (anterior: Resultado, dados: FormData) => Promise<Resultado>;

/** Cria o login de um cliente e mostra o recado pronto para o WhatsApp. */
export function NovoAcesso({ acao, nome, email }: { acao: Acao; nome: string; email: string }) {
  const [senha, setSenha] = useState("");
  const [aberto, setAberto] = useState(false);
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  useEffect(() => setSenha(gerarSenha()), []);
  return (
    <div className="flex flex-col gap-4">
      {acesso && <DadosDeAcesso acesso={acesso} titulo={`Mande o acesso para ${acesso.nome}`} onFechar={() => setAcesso(null)} />}
      {!aberto && (
        <Botao type="button" variante="secundario" className="self-start" onClick={() => setAberto(true)}>
          Criar acesso
        </Botao>
      )}
      {aberto && (
      <Assistente
        acao={acao}
        limparAoSalvar
        textoBotao="Criar acesso"
        aoSalvar={(e) => {
          if (e.acesso) setAcesso(e.acesso);
          setSenha(gerarSenha());
          setAberto(false); // fica só o quadro com a senha
        }}
      >
        <Passo titulo="Quem vai entrar">
          <Rotulo texto="Nome">
            <Campo name="nome" defaultValue={nome} required />
          </Rotulo>
          <Rotulo texto="Email (é o login)">
            <Campo name="email" type="email" autoComplete="off" autoCapitalize="none" defaultValue={email} required />
          </Rotulo>
        </Passo>
        <Passo titulo="Senha inicial" dica="Já vem uma sugerida. Pode trocar se quiser.">
          <Rotulo texto="Senha (mínimo 6 letras ou números)">
            <Campo name="senha" type="text" voz={false} minLength={6} defaultValue={senha} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          </Rotulo>
        </Passo>
      </Assistente>
      )}
    </div>
  );
}
