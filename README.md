# Patrulha da Cidade

Câmeras de vigilância, nossas e de clientes, ao vivo e gravadas. O cliente paga uma
assinatura mensal por **local** e **quantidade** e escolhe quais câmeras quer ver.

- **Site** (este repositório): Next.js 14 + Postgres, no EasyPanel.
- **Servidor de vídeo** (pasta [`video/`](video/LEIA-ME.md)): máquina separada, com os HDs.

Variáveis de ambiente: veja [`.env.example`](.env.example). Regras do projeto: [`CLAUDE.md`](CLAUDE.md).

## Publicar o site no EasyPanel

1. Projeto `patrulha`: serviço Postgres `db` (banco `patrulha`) e serviço app pelo GitHub, ramo `master`, Dockerfile, porta 80.
2. Preencher o Ambiente. `SISTEMA_SEGREDO` e `VIDEO_SEGREDO` são textos longos sorteados (um diferente do outro).
3. Implantar. O banco se monta sozinho na partida.
4. Abrir o site e criar o administrador.
5. Seguir `video/LEIA-ME.md` na máquina de vídeo.
6. Cora: preencher as variáveis e rodar uma vez `scripts/cora-registrar-webhook.mjs` com `https://<site>/api/webhooks/cora`.

O site precisa rodar em **uma cópia só** (sem réplicas): a rotina de vídeo e cobrança vive dentro dele.
