# Documentação de reconstrução — YouStudio Desktop

## Objetivo

Este pacote documenta a análise do repositório `everaldobass/youtube-creator` (snapshot recebido em ZIP) e especifica a migração para uma aplicação Desktop Windows/macOS/Linux baseada em Electron.js. A documentação distingue funcionalidades confirmadas no código/README, decisões recomendadas e pontos que exigem validação durante a implementação.

## Documentos

1. `01-ANALISE-DO-PROJETO.md` — inventário técnico, funcionalidades, arquitetura atual e observações.
2. `02-ESPECIFICACAO-DESKTOP-ELECTRON.md` — arquitetura alvo, segurança, dados, arquivos, integrações e distribuição.
3. `03-PLANO-DE-MIGRACAO-E-ACEITE.md` — fases, ordem de implementação, riscos e critérios de aceite.
4. `04-BUILD-RUNTIME.md` — decisões de empacotamento e runtime (Electron, Prisma, Nest, mídia, FFmpeg, segredos) e spike de validação.
5. `05-SPIKE-RESULTS.md` — resultado do spike: provas 1–7, 8, 9, 10, 11, 12, 13, 14, 15 e 16 aprovadas no build empacotado.
6. `06-IPC-CONTRACT.md` — contrato IPC: envelope, erros, eventos, mídia, arquivos e as 93 operações.
7. `MASTER_PROMPT.md` — prompt principal para entregar a outra IA desenvolvedora.

`evidencias/` traz as capturas de tela das provas 9, 10, 11, 12, 13, 14, 15 e 16 e o quadro com a
legenda da prova 8, tiradas do build empacotado.

## Como usar com outra IA

1. Envie o ZIP do projeto original e todos estes documentos.
2. Comece pela leitura integral do `MASTER_PROMPT.md`.
3. Peça primeiro auditoria e plano detalhado, sem alterações no código.
4. Depois solicite implementação fase a fase, com testes e commits pequenos.
5. Não aceite uma versão que substitua funcionalidades por telas estáticas ou dados simulados.

## Estado atual

As decisões de runtime (`04`) e o contrato IPC (`06`) já estão fechados e **validados por execução** (`05`), no build empacotado. A implementação do backend e do shell existe no repositório `youstudio-desktop`; a migração da interface (Fase 3) tem oito fatias verticais inteiras, verificadas de ponta a ponta dirigindo a UI real:

- **Definições + Títulos + Configurações** (prova 9);
- **Roteiro + revisão editorial** (prova 10) — com geração por IA convertida em **job** com progresso real, importação/exportação de Markdown por diálogo nativo e gate de avanço igual ao do app web;
- **Narração + versões de áudio** (prova 11) — com **TTS real** (Fish Audio) pelo job da fila, player local pelo protocolo `youstudio-media://`, amostra de voz, versões guardadas para comparação, aprovação por cena e gate de avanço;
- **Imagens + storyboard** (prova 12) — com o fluxo do produto decidedo para o Desktop: **a imagem é criada fora do app** (Google Flow/Nano Banana) e **enviada** para a cena pelo diálogo nativo do sistema. A tela mostra o prompt de cada cena para copiar, o guia de estilo com autosave, o export dos dois Markdown (com as URLs reescritas e as imagens atuais ao lado do `.md`), a verificação imagem × narração (job com IA de visão) e o card de mapas e linhas do tempo;
- **Tags e otimização de SEO** (prova 13) — com geração pela IA (22 tags reais com chave no cofre), edição manual, contador de caracteres no mesmo cálculo do YouTube Studio, limite de 500 caracteres respeitado **antes** de ir ao banco e gravações serializadas para a lista inteira não se atropelar;
- **Thumbnails e testes A/B de CTR** (prova 14) — com o mesmo fluxo do produto: **a imagem é criada fora do app** (Google Flow/Nano Banana) e **enviada** para a variação pelo diálogo nativo. A etapa funciona **sem chave de IA**: as quatro variações podem ser criadas à mão e o texto que aparece na arte é digitado no app (autosave no blur). O download é feito pelo Main (com `showSaveDialog`) e o export dos prompts é salvo em Markdown;
- **Descrição, capítulos e SEO** (prova 15) — a descrição é escrita à mão (autosave no blur) ou gerada pela IA, e os capítulos **existem sem chave**: os tempos saem da linha do tempo real do vídeo (o começo de cenas de verdade, que é o que o YouTube aceita) e o título de cada um sai da narração da cena. A geração pela IA escreve o gancho, o resumo, a chamada para se inscrever e as hashtags;
- **Vídeo final e publicação** (prova 16) — a última etapa, portada por inteiro: a prévia com movimento de câmera e legendas queimadas, os ajustes (câmera, legendas, tamanho, posição, estilo e a música com volume/ducking/crédito), a **revisão final** (roteiro, fontes, imagens, duração, formato), a **análise de áudio** (LUFS, true peak, silêncio) e a **montagem do MP4** (job com progresso real, H.264 + AAC). O MP4 e o ZIP do projeto são baixados pelo Main: o binário vai **direto do stream para o disco** e o `showSaveDialog` do sistema decide o nome e o lugar. Sem narração, a tela avisa **quais cenas** estão faltando e o botão de montar fica travado — a falha é honesta.

Além disso:

- **Prova 8 (FFmpeg + fontes)** — o build empacotado renderizou um vídeo de
  3 s com legenda queimada em H.264/AAC usando a **fonte empacotada**, com o
  FFmpeg tanto do sistema (`path`) quanto empacotado (`empacotado`);
- **Geração real de roteiro pela IA** — com chave no cofre (`safeStorage`), o
  job rodou de verdade: progresso visível, fases reais, cenas persistidas
  dentro da margem de tempo;
- **Geração real de narração** — com a chave do Fish Audio no cofre (ou no
  ambiente), as cenas foram narradas de verdade: o WAV existe no storage e é
  servido pelo protocolo local (`200`, `audio/wav`), com versões, aprovação e
  avanço de etapa conferidos no banco;
- **Upload real de imagem** — um PNG de verdade (gerado localmente, sem
  rede) foi enviado pela tela da etapa 5: o tipo vem da **assinatura** do
  arquivo, o limite de 10 MB é conferido no Main, a miniatura é servida pelo
  protocolo local (`200`, `image/png`) e o `.md` exportado tem as URLs da API
  reescritas para caminho relativo, com as imagens ao lado;
- **Upload real de thumbnail** — a mesma imagem foi enviada para uma
  variação da etapa 7: o backend a recorta para 1280×720 e a serve pelo
  protocolo local (`200`, `image/jpeg`); a escolha da melhor variação
  fica no banco e o download grava o arquivo no disco;
- **Montagem real do vídeo** — com narração (Fish Audio) e imagem em todas
  as cenas, a etapa 9 montou o MP4 **de verdade** no build empacotado:
  H.264 + AAC na resolução do projeto, com a música de fundo mixada e as
  legendas queimadas na fonte empacotada. O arquivo baixado pelo Main foi
  conferido no disco com o `ffprobe` (1920×1080, 74,6 s, H.264 + AAC), e o
  ZIP do projeto saiu com imagens, áudios, `legendas.srt`, `tempos.json`, a
  música, a thumbnail escolhida e o `projeto.json` — **sem nenhuma chave de
  API** dentro.

Dois pontos continuam **abertos e são decisões, não código**:

- **Gate jurídico do FFmpeg** — o binário com `libx264` é GPL; empacotá-lo no
  produto distribuído exige parecer, aviso de licença e oferta do
  código-fonte. A parte técnica está pronta (`scripts/prepare-ffmpeg.mjs`).
- **Plataformas** — Windows e macOS não foram testados; só o `--dir` do Linux.

O que ainda falta na interface é a **importação de projeto ZIP** (`files.pick`
+ token de upload): o app web tem a tela, o Desktop não — o pacote exportado
na etapa 9 ainda não pode ser reaberto por dentro do app. Continua pendente
também o *seek* em vídeo real (a prévia da etapa 9 é a simulação com
movimento de câmera e legendas, não o MP4 final), e a etapa 9 avisa na tela
quando o FFmpeg não está disponível no computador.

## Limites desta análise

A análise foi feita sobre o conteúdo do ZIP disponibilizado, não sobre execução funcional em cada sistema operacional. Não foram executados `pnpm install`, builds, migrações ou testes de integração. O README e o código foram usados como fonte; itens marcados como recomendação são decisões de arquitetura propostas para a versão Desktop, não funcionalidades já existentes.
