# Servidor de vídeo

Máquina só para vídeo: recebe as câmeras, grava e entrega ao vivo. Três programas:

| Programa | O que faz |
| --- | --- |
| MediaMTX | recebe as câmeras, grava em disco, apaga o que passou do prazo |
| Porteiro (`porteiro.mjs`) | entrega as gravações por partes, como o iPhone exige |
| Caddy | põe o cadeado (HTTPS) |

O servidor de vídeo não decide nada: a cada acesso ele pergunta ao site quem pode.
Se o site cair, a gravação continua, mas ninguém novo consegue assistir.

## Que máquina

- Ubuntu Server com Docker. O vídeo não é convertido, então o processador é pouco exigido.
- **Disco:** cada câmera a 2 Mbps usa uns 21 GB por dia. Exemplo: 20 câmeras × 7 dias = 3 TB; × 30 dias = 13 TB.
  HD próprio para vigilância, separado do disco do sistema.
- **Internet:** cada pessoa assistindo uma câmera gasta uns 2 Mbps de saída.

## Instalar

1. DNS: criar `video.ilnet.com.br` apontando para o IP público da máquina.
2. Liberar na internet só as portas **80, 443 e 1935**. As outras ficam fechadas.
3. Copiar esta pasta para a máquina e montar o HD em `/mnt/gravacoes`.
4. `cp .env.example .env` e preencher. O `VIDEO_SEGREDO` é o mesmo do Ambiente do site.
5. `docker compose up -d`
6. No site, preencher `VIDEO_URL` e `VIDEO_SEGREDO` e implantar. O painel mostra o espaço do disco quando a ligação está certa.

A máquina precisa alcançar as câmeras em RTSP (porta 554) pela rede interna. **Nunca** abra a porta 554 das câmeras para a internet.

## Configurar cada câmera

- Vídeo **H.264** (não H.265: não toca em todo navegador).
- Quadro-chave (I-frame) de 1 em 1 segundo: é o que faz a imagem abrir rápido.
- Taxa em torno de 2 Mbps em Full HD, 15 quadros por segundo.
- Microfone desligado.
- Data e hora automáticas (NTP) e senha própria em cada uma.

Câmera em outra internet: use "A câmera envia (RTMP)". O endereço pronto aparece na tela dela.
O RTMP não é cifrado no caminho; quando der, prefira uma VPN até a nossa rede e o modo RTSP.
