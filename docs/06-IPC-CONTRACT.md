# 06 — Contrato IPC

> Derivado dos 89 handlers reais em `apps/api/src/**/*.controller.ts` (não do README).
> Transporte e runtime definidos em `04-BUILD-RUNTIME.md`; provas em `05-SPIKE-RESULTS.md`.
>
> **Regra:** o renderer nunca conhece porta, token, caminho de arquivo ou chave. Toda operação passa por um canal allowlisted.

## 1. Envelope

Toda chamada retorna um objeto serializável. `throw` não é usado porque o Electron só preserva a mensagem de um `Error` — código, detalhes e `retryable` se perderiam.

```ts
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export interface AppError {
  code: AppErrorCode;
  /** Mensagem em pt-BR, pronta para exibir. */
  message: string;
  /** Zod `flatten()`, campos inválidos, etc. Nunca contém segredo. */
  details?: unknown;
  retryable: boolean;
  requestId: string;
}
```

O preload **não** desembrulha: devolve o `Result` cru para o renderer decidir (mostrar erro inline, toast ou bloquear a etapa). Um helper `unwrap()` na camada de aplicação do renderer lança um `AppError` tipado quando conveniente.

### 1.1 Códigos

| Código | Origem | `retryable` |
|---|---|---|
| `VALIDATION` | 400/422 ou Zod no Main | não |
| `UNAUTHORIZED` | 401/403 | não |
| `NOT_FOUND` | 404 | não |
| `CONFLICT` | 409 | não |
| `TOO_LARGE` | 413 | não |
| `RATE_LIMIT` | 429 | sim (com backoff) |
| `PROVIDER_UNAVAILABLE` | 502/503/504, erro de IA/TTS | sim |
| `INTERNAL` | 500 | não |
| `BACKEND_DOWN` | utilityProcess morto / fetch recusado | sim |
| `FFMPEG_MISSING` | localizador não achou binário | não |
| `FFMPEG_FAILED` | saída ≠ 0 | não |
| `STORAGE_FULL` | `ENOSPC` | não |
| `IO_ERROR` | permissão, disco, arquivo sumido | não |
| `FILE_TOKEN_INVALID` | token de upload expirado/usado | não |
| `JOB_CANCELLED` | cancelamento solicitado | não |

Mapeamento HTTP no Main:

```ts
const MAPA: Record<number, AppErrorCode> = {
  400: 'VALIDATION', 401: 'UNAUTHORIZED', 403: 'UNAUTHORIZED', 404: 'NOT_FOUND',
  409: 'CONFLICT', 413: 'TOO_LARGE', 422: 'VALIDATION', 429: 'RATE_LIMIT',
  502: 'PROVIDER_UNAVAILABLE', 503: 'PROVIDER_UNAVAILABLE', 504: 'PROVIDER_UNAVAILABLE',
};
```

## 2. Convenções

- Canal = `<dominio>.<acao>`, sempre 1:1 com uma rota. Nada de canal "genérico".
- **Parâmetros sempre um objeto único**: `projects.update({ id, input })`. Permite evoluir sem quebrar posição.
- Nomes de campo espelham o DTO (`projectId`, `sceneId`, `titleId`, `thumbId`, `assetId`, `issueId`, `versaoId`, `jobId`).
- `Saída` referencia os DTOs de `packages/shared/src/index.ts`.
- `T` = timeout do fetch no Main. Padrão CRUD: 15 s. Chamada de IA síncrona: 180 s. Render/download: sem timeout (streaming).

## 3. Eventos (Main → renderer)

Eventos usam `webContents.send` e assinatura com `on`/`off`. Toda assinatura retorna uma função de cancelamento.

| Evento | Payload | Quando |
|---|---|---|
| `backend:state` | `{ state: 'starting'\|'ready'\|'restarting'\|'down', message?: string }` | boot, crash, restart |
| `jobs:changed` | `{ projectId: string, jobs: JobDto[] }` | poll de 1 s enquanto houver job ativo |
| `export:progress` | `{ projectId: string, progresso: number, status: JobStatus }` | poll de 1 s durante render |
| `files:dropped` | `{ token: string, name: string, size: number }` | arrastar-e-soltar validado no Main |

**Estratégia de polling:** o Main só polla `GET /projects/:id/jobs` e `GET /projects/:id/export` enquanto existir assinatura ativa **e** houver job em `fila`/`executando`. Sem assinatura, zero tráfego. Isso substitui o polling HTTP do `apps/web/lib/use-polling.ts` sem tocar no backend.

> `JobDto` não tem campo de progresso. Progresso real existe **só** para render (`ExportResponse.progresso`, em memória) e verificação de imagens (`ImagesResponse.verificacaoProgresso`). Para os demais jobs o evento reporta apenas status. Ver §9.

## 4. Mídia (`youstudio-media://`)

Endpoints que hoje devolvem `StreamableFile` (imagem, áudio, MP3) **não** atravessam o IPC como buffer.

```ts
interface MediaRef {
  mediaUrl: string;   // youstudio-media://<hash>?v=<versao>
  mime: string;
  bytes: number;
}
```

Fluxo: Main busca o binário na API → grava em `userData/storage/temp/media-cache/<sha256>` → devolve `MediaRef`. O protocolo serve o arquivo com Range (D5). A chave de cache usa o `versao`/`versaoMidia` que os DTOs já expõem, então imagem nova invalida a URL sozinha.

Limpeza: cache expira em 24 h ou quando `temp/` passa de 500 MB (LRU).

**Implementação:** o contrato público expõe um canal por operação (`narration.audio`, `images.sceneImage`, `thumbnails.image`, …). Por baixo, todas usam um único primitivo interno no Main:

```ts
media.fetch({ kind: 'scene-image' | 'scene-audio' | 'scene-version-audio' | 'thumbnail'
            | 'visual' | 'music' | 'library-audio' | 'quality-preview' | 'narration-sample',
             ...ids })
```

`kind` é uma união discriminada validada com Zod no Main — o renderer não consegue montar um caminho arbitrário. Cada `kind` mapeia para uma rota fixa da API, definida em uma tabela no código.

## 5. Arquivos (upload e download)

### 5.1 Upload
O renderer nunca recebe caminho. Dois passos:

```ts
files.pick({ kind: 'image' | 'audio' | 'zip' | 'markdown', multiple?: boolean })
  → { files: Array<{ token: string, name: string, size: number, mime: string }> }

images.uploadScene({ sceneId, token })   // Main lê, valida e converte para base64
```

- Token: 32 bytes aleatórios, uso único, TTL 10 min, guardado só em memória do Main.
- Main valida tamanho e **MIME real** (magic bytes), não a extensão.
- `kind` define filtros do diálogo e limites: imagem ≤ 10 MB, áudio ≤ 30 MB, ZIP ≤ `IMPORT_MAX_MB` (500 MB), Markdown ≤ 200 KB.

### 5.2 Download
Sempre com diálogo nativo e streaming para disco; nunca `Buffer` no renderer.

```ts
exports.saveMp4({ projectId })  → { savedPath: string | null }   // null = usuário cancelou
exports.saveZip({ projectId })  → { savedPath: string | null }
scenes.saveMarkdown({ projectId }) → { savedPath: string | null }
images.savePromptsMarkdown({ projectId, variante: 'completo' | 'enxuto' }) → { savedPath: string | null }
```

`POST /projects/import*` usa multipart: o Main monta `FormData` com `Blob` a partir do token.

## 6. Superfície completa

### 6.1 Saúde e diagnóstico

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `diag.status` | `GET /health` + local | — | `DiagStatus` | 5 s |
| `diag.openLogs` | local | — | `void` | — |
| `diag.exportBundle` | local | — | `{ savedPath }` | — |

`DiagStatus` = o do spike + `dbSchemaVersion`, `ffmpeg`, `fontes`, `jobsInterrompidos`, `espacoLivre`.

> **Atualizado pela prova 8.** O campo `ffmpeg` já é **real**: o backend
> responde o status do localizador em `GET /health` e o Main o repassa no
> `diag:status`. O shape é:
>
> ```ts
> interface DiagFfmpeg {
>   disponivel: boolean;
>   caminho: string | null;
>   origem: 'override' | 'empacotado' | 'path' | null;
>   versao: string | null;
>   filtrosFaltantes: string[];
>   encodersFaltantes: string[];
>   erro: string | null;
> }
> ```
>
> `origem` é a origem **efetiva** (D6): override do usuário → empacotado →
> `PATH`. `filtrosFaltantes`/`encodersFaltantes` dizem o que falta para o
> pipeline funcionar — é o que permite avisar *"falta o encoder H.264"* no
> Diagnóstico, em vez de deixar o render falhar na frente do usuário.

### 6.2 Projetos

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `projects.list` | `GET /projects` | — | `ProjectDto[]` | 15 s |
| `projects.get` | `GET /projects/:id` | `{ projectId }` | `ProjectDto` | 15 s |
| `projects.create` | `POST /projects` | `{ input: CreateProjectInput }` | `ProjectDto` | 15 s |
| `projects.update` | `PATCH /projects/:id` | `{ projectId, input: UpdateProjectInput }` | `ProjectDto` | 15 s |
| `projects.advance` | `POST /projects/:id/advance` | `{ projectId, etapa: StepSlug }` | `ProjectDto` | 15 s |
| `projects.duplicate` | `POST /projects/:id/duplicate` | `{ projectId }` | `ProjectDto` | 30 s |
| `projects.remove` | `DELETE /projects/:id` | `{ projectId }` | `void` | 60 s |

`projects.remove` apaga storage em cascata: exige confirmação no renderer antes.

### 6.3 Títulos (IA síncrona)

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `titles.list` | `GET /projects/:id/titles` | `{ projectId }` | `TitleDto[]` | 15 s |
| `titles.generate` | `POST /projects/:id/titles/generate` | `{ projectId }` | `TitleDto[]` | **180 s** |
| `titles.update` | `PATCH /titles/:titleId` | `{ titleId, texto }` | `TitleDto` | 15 s |
| `titles.useIdeia` | `POST /projects/:id/titles/use-ideia` | `{ projectId }` | `ProjectDto` | 30 s |
| `titles.select` | `POST /projects/:id/titles/:titleId/select` | `{ projectId, titleId }` | `ProjectDto` | 15 s |

### 6.4 Roteiro (job de IA + import/export)

> **Atualizado pela prova 10.** No Desktop a geração virou **job** (§12.1): o endpoint enfileira e responde na hora. A coluna "Tipo" substitui a coluna "T" (timeout) nesta seção.

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `scenes.list` | `GET /projects/:id/scenes` | `{ projectId }` | `ScenesResponse` | leitura |
| `scenes.generate` | `POST /projects/:id/script/generate` | `{ projectId }` | `{ job: JobDto }` | **job** `roteiro` |
| `scenes.regenerate` | `POST /scenes/:sceneId/regenerate` | `{ sceneId }` | `SceneDto` | **job** `roteiro` |
| `scenes.add` | `POST /projects/:id/scenes` | `{ projectId, depoisDaCena? }` | `ScenesResponse` | mutação |
| `scenes.reorder` | `POST /projects/:id/scenes/reorder` | `{ projectId, ids }` | `ScenesResponse` | mutação |
| `scenes.update` | `PATCH /scenes/:sceneId` | `{ sceneId, input: UpdateSceneInput }` | `SceneDto` | mutação |
| `scenes.remove` | `DELETE /scenes/:sceneId` | `{ sceneId }` | `void` | mutação |
| `script.import` | `POST /projects/:id/script/import` | `{ projectId, markdown }` | `ImportRoteiroResponse` | mutação, 60 s |
| `script.prompt` | `GET /projects/:id/script/prompt` | `{ projectId }` | `{ nome, markdown }` | leitura, 30 s |
| `script.export` | `GET /projects/:id/script.md` | `{ projectId }` | `{ cancelado, caminho? }` | download (Main) |
| `jobs.list` | `GET /projects/:id/jobs` | `{ projectId }` | `JobDto[]` | leitura (polling) |
| `jobs.retry` | `POST /jobs/:jobId/retry` | `{ jobId }` | `JobDto` | mutação |

O job do roteiro carrega `progresso` (0–100) e `fase` (texto legível). Quem
acompanha é o renderer, por `jobs.list` a cada 1,5 s.

O import/export de arquivo **não** passa pelo renderer: `files.pickMarkdown`
entrega o conteúdo ao renderer e `script.export`/`files.saveText` abrem o
diálogo nativo no Main. O renderer nunca recebe um caminho de arquivo.

### 6.5 Narração (jobs)

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `narration.get` | `GET /projects/:id/narration` | `{ projectId }` | `NarrationResponse` | leitura |
| `narration.generate` | `POST /projects/:id/narration/generate` | `{ projectId, todas? }` | `NarrationResponse` | **job** `narracao` |
| `narration.approve` | `POST /projects/:id/narration/approve` | `{ projectId }` | `NarrationResponse` | mutação |
| `narration.sample` | `POST /projects/:id/narration/sample` | `{ projectId }` | `MediaRef` (audio/wav) | mídia, 120 s |
| `narration.generateScene` | `POST /scenes/:sceneId/narration` | `{ sceneId }` | `NarrationResponse` | **job** `narracao` |
| `narration.approveScene` | `POST /scenes/:sceneId/narration/approve` | `{ sceneId }` | `SceneDto` | mutação |
| `narration.audio` | `GET /scenes/:sceneId/audio` | `{ sceneId }` | `MediaRef` (audio/wav) | mídia |
| `narration.versions` | `GET /scenes/:sceneId/audio/versions` | `{ sceneId }` | `AudioVersaoDto[]` | leitura |
| `narration.versionAudio` | `GET /scenes/:sceneId/audio/versions/:versaoId` | `{ sceneId, versaoId }` | `MediaRef` | mídia |
| `narration.useVersion` | `POST /scenes/:sceneId/audio/versions/:versaoId/use` | `{ sceneId, versaoId }` | `SceneDto` | mutação |

> **Atualizado pela prova 11.** O canal exists e foi exercitado no build
> empacotado, com narração real. No Desktop, a mídia de narração **não** é um
> canal próprio: `narration.sample`, `narration.audio` e `narration.versionAudio`
> são as três entradas de `media.fetch` (`kind: 'narration-sample'`,
> `'scene-audio'`, `'scene-version-audio'`), e o `MediaRef` devolvido é a URL
> `youstudio-media://` que o `<audio>` consome. A chave e o ID da voz do Fish
> Audio são configurados em Configurações e vivem no cofre do sistema; o Main
> informa a origem (cofre ou ambiente) para a tela não desabilitar o que está
> funcionando.

### 6.6 Imagens

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `images.get` | `GET /projects/:id/images` | `{ projectId }` | `ImagesResponse` | leitura |
| `images.savePromptsMarkdown` | `GET /projects/:id/images/prompts.md` | `{ projectId }` | `{ savedPath }` | download |
| `images.savePromptImageMarkdown` | `GET /projects/:id/images/prompt-criar-img.md` | `{ projectId }` | `{ savedPath }` | download |
| `images.verify` | `POST /projects/:id/images/verify` | `{ projectId }` | `ImagesResponse` | **job** `verificacao` |
| `images.updateStyle` | `PATCH /projects/:id/style` | `{ projectId, estiloVisual }` | `ProjectDto` | mutação |
| `images.generate` | `POST /projects/:id/images/generate` | `{ projectId, todas? }` | `ImagesResponse` | **job** `imagem` |
| `images.approve` | `POST /projects/:id/images/approve` | `{ projectId }` | `ImagesResponse` | mutação |
| `images.generateScene` | `POST /scenes/:sceneId/image` | `{ sceneId }` | `ImagesResponse` | **job** `imagem` |
| `images.uploadScene` | `POST /scenes/:sceneId/image/upload` | `{ sceneId, token }` | `SceneDto` | upload |
| `images.sceneImage` | `GET /scenes/:sceneId/image` | `{ sceneId }` | `MediaRef` | mídia |

**Estado no Desktop (prova 12):** implementados `images.get`, `images.updateStyle`,
`images.verify`, `images.approve`, `images.uploadScene` (individual e **em
lote**, por pasta) e o export dos dois Markdown. Os canais `images.generate` e
`images.generateScene` **não existem no Desktop**: lá a imagem é criada fora do
app e enviada, então não há job de geração de imagem na tela.

> `prompts.md` inclui URLs absolutas da API (`PUBLIC_API_URL` ou host da requisição). No Desktop isso geraria `127.0.0.1:<porta>` no arquivo exportado. **Correção aplicada (prova 12):** o Main baixa a imagem atual da cena, salva em `imagens/cena-00N.<ext>` ao lado do documento e reescreve a URL para o caminho relativo `imagens/cena-00N.<ext>` — o `.md` abre em qualquer visualizador, sem depender do app.

### 6.7 Tags

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `tags.get` | `GET /projects/:id/tags` | `{ projectId }` | `TagsResponse` | 15 s |
| `tags.generate` | `POST /projects/:id/tags/generate` | `{ projectId }` | `TagsResponse` | **120 s** |
| `tags.save` | `PUT /projects/:id/tags` | `{ projectId, tags }` | `TagsResponse` | 15 s |

**Estado no Desktop (prova 13):** os três canais implementados. O salvamento
recebe a lista **inteira** (o backend apaga e regrava as tags, preservando a
ordem enviada), e a tela **serializa** as chamadas: duas escritas sobrepostas
fariam a que commitasse por último vencer. O limite (25 tags, 100 caracteres
por tag, 500 no total) é conferido no Main com Zod e de novo na tela antes do
envio.

### 6.8 Thumbnails

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `thumbnails.list` | `GET /projects/:id/thumbnails` | `{ projectId }` | `ThumbnailsResponse` | leitura |
| `thumbnails.generate` | `POST /projects/:id/thumbnails/generate` | `{ projectId }` | `ThumbnailsResponse` | **job** `thumbnail` |
| `thumbnails.manual` | `POST /projects/:id/thumbnails/manual` | `{ projectId }` | `ThumbnailsResponse` | mutação |
| `thumbnails.update` | `PATCH /thumbnails/:thumbId` | `{ thumbId, textoNaImagem }` | `ThumbnailDto` | mutação |
| `thumbnails.select` | `POST /thumbnails/:thumbId/select` | `{ thumbId }` | `ThumbnailDto` | mutação |
| `thumbnails.regenerate` | `POST /thumbnails/:thumbId/regenerate` | `{ thumbId }` | `ThumbnailsResponse` | **job** `thumbnail` |
| `thumbnails.upload` | `POST /thumbnails/:thumbId/image/upload` | `{ thumbId, token }` | `ThumbnailDto` | upload |
| `thumbnails.image` | `GET /thumbnails/:thumbId/image` | `{ thumbId }` | `MediaRef` | mídia |

**Estado no Desktop (prova 14):** implementados `thumbnails.get`,
`thumbnails.generate`, `thumbnails.manual`, `thumbnails.update`,
`thumbnails.select`, `thumbnails.upload` e `thumbnails.download` (o download
não é um canal HTTP: o Main busca o binário e o `showSaveDialog` decide onde
o arquivo vai). O canal `thumbnails.regenerate` **não existe no Desktop**:
lá a imagem é criada fora do app e enviada, então não há job de geração de
imagem na tela — igual a `images.generate`.

> **Correção de backend (prova 14):** `POST /projects/:id/thumbnails/manual`
> foi acrescentado ao backend. Sem ele, a etapa 7 dependia da IA de **texto**
> para existir: numa máquina sem chave não havia nem um espaço para enviar a
> primeira thumbnail. O canal cria as quatro variações sem chamar a IA (texto
> vazio) e não apaga o que já existe. O app web segue usando `/generate`.

> **Correção de backend (prova 14):** o prompt da thumbnail (`promptThumbnail`)
> deixava de pedir texto vazio (`texto grande e legível …: ""`), o que fazia a
> IA inventar palavras. Sem texto definido, o prompt pede imagem **sem texto**.

### 6.9 Descrição

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `description.get` | `GET /projects/:id/description` | `{ projectId }` | `DescriptionResponse` | 15 s |
| `description.generate` | `POST /projects/:id/description/generate` | `{ projectId }` | `DescriptionResponse` | **180 s** |
| `description.chapters` | `POST /projects/:id/description/chapters` | `{ projectId }` | `DescriptionResponse` | 15 s |
| `description.save` | `PUT /projects/:id/description` | `{ projectId, descricao }` | `DescriptionResponse` | 15 s |

**Estado no Desktop (prova 15):** implementados `description.get`,
`description.generate`, `description.chapters` e `description.save`. O texto é
salvo no blur (5000 caracteres, o mesmo limite do backend), e o renderer
mostra as duas primeiras linhas (as que aparecem antes do "mostrar mais").

> **Correção de backend (prova 15):** `POST /projects/:id/description/chapters`
> foi acrescentado ao backend. Sem ele, os capítulos só nasciam dentro do
> `/generate`, que chama o modelo de **texto**: numa máquina sem chave a etapa
> ficava sem capítulos — e o YouTube só mostra capítulos com 3 ou mais. O
> canal cria a lista **sem IA**: os tempos vêm da linha do tempo real (começo
> de uma cena de verdade) e o título de cada um sai da narração da cena. O
> app web segue usando `/generate`.


### 6.10 Editorial

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `editorial.get` | `GET /projects/:id/editorial` | `{ projectId }` | `EditorialResponse` | leitura |
| `editorial.review` | `POST /projects/:id/editorial/review` | `{ projectId }` | `EditorialResponse` | **job** `editorial` |
| `editorial.accept` | `POST /editorial/issues/:issueId/accept` | `{ issueId }` | `EditorialIssueDto` | mutação |
| `editorial.reject` | `POST /editorial/issues/:issueId/reject` | `{ issueId }` | `EditorialIssueDto` | mutação |

### 6.11 Elementos visuais

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `visual.list` | `GET /projects/:id/visual` | `{ projectId }` | `VisualAssetsResponse` | leitura |
| `visual.create` | `POST /projects/:id/visual` | `{ projectId, input: CreateVisualAssetInput }` | `VisualAssetDto` | mutação |
| `visual.update` | `PATCH /visual/:assetId` | `{ assetId, input: UpdateVisualAssetInput }` | `VisualAssetDto` | mutação |
| `visual.regenerate` | `POST /visual/:assetId/regenerate` | `{ assetId }` | `VisualAssetsResponse` | **job** `visual` |
| `visual.upload` | `POST /visual/:assetId/upload` | `{ assetId, token }` | `VisualAssetDto` | upload |
| `visual.remove` | `DELETE /visual/:assetId` | `{ assetId }` | `void` | mutação |
| `visual.image` | `GET /visual/:assetId/image` | `{ assetId }` | `MediaRef` | mídia |

**Estado no Desktop (prova 12):** implementados `visual.list`, `visual.create`,
`visual.update`, `visual.remove` e `visual.upload`. O `visual.create` envia
`gerar: false` — flag nova no `CreateVisualAssetInput` (`packages/shared`) que
faz o backend **não** enfileirar o job de geração: no Desktop a imagem do
mapa/linha do tempo também é criada fora do app e enviada. O app web não
manda a flag e continua gerando pela IA. O `visual.regenerate` (job `visual`)
não existe no Desktop, pela mesma razão.

### 6.12 Música

| Canal | HTTP | Entrada | Saída | Tipo |
|---|---|---|---|---|
| `music.get` | `GET /projects/:id/music` | `{ projectId }` | `MusicResponse` | leitura |
| `music.upload` | `POST /projects/:id/music/upload` | `{ projectId, token, nome?, artista? }` | `MusicResponse` | upload, 60 s |
| `music.useLibrary` | `POST /projects/:id/music/library` | `{ projectId, arquivo }` | `MusicResponse` | mutação |
| `music.configure` | `PATCH /projects/:id/music` | `{ projectId, volume?, ducking?, credito? }` | `MusicResponse` | mutação |
| `music.remove` | `DELETE /projects/:id/music` | `{ projectId }` | `MusicResponse` | mutação |
| `music.audio` | `GET /projects/:id/music/audio` | `{ projectId }` | `MediaRef` | mídia |
| `music.libraryAudio` | `GET /music/library/audio` | `{ arquivo }` | `MediaRef` | mídia |

`arquivo` é um nome vindo de `MusicResponse.biblioteca` — o Main valida que pertence à lista antes de repassar.

**Estado no Desktop (prova 16):** implementados `music.get`, `music.upload`,
`music.useLibrary`, `music.configure` e `music.remove`. A música é um arquivo
do **computador do usuário**: a escolha é um `showOpenDialog` no Main (com
validação de extensão e limite de 30 MB) e o renderer nunca vê o caminho.
`MusicResponse.biblioteca.pasta` é um caminho absoluto — o Main **remove esse
campo** antes de responder (`semPastaBiblioteca`), e quem abre a pasta é o Main
(`files.openMusicLibrary` → `shell.openPath`).

### 6.13 Qualidade

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `quality.audio` | `GET /projects/:id/quality/audio` | `{ projectId }` | `AudioAnalise` | **120 s** |
| `quality.audioPreview` | `GET /projects/:id/quality/audio/preview` | `{ projectId, segundos? }` | `MediaRef` (audio/mpeg) | **120 s** |
| `quality.captions` | `GET /projects/:id/quality/captions` | `{ projectId }` | `LegendasAnalise` | 60 s |
| `quality.review` | `GET /projects/:id/quality/review` | `{ projectId }` | `RevisaoFinalResponse` | 60 s |

`quality.audio` e `audioPreview` invocam FFmpeg: se `FFMPEG_MISSING`, retornar esse código e um link para o Diagnóstico.

**Estado no Desktop (prova 16):** implementados `quality.review`,
`quality.audio` e `quality.captions`. A **prévia da mixagem** não é um canal
separado: ela sai pelo protocolo `youstudio-media://` (`media.fetch` com o
kind `quality-preview`), como toda a mídia — o renderer não faz `fetch` para a
API e não conhece a porta.

### 6.14 Jobs

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `jobs.list` | `GET /projects/:id/jobs` | `{ projectId }` | `JobDto[]` | 15 s |
| `jobs.retry` | `POST /jobs/:jobId/retry` | `{ jobId }` | `JobDto` | 30 s |

`JobDto` carrega `progresso` (0–100) e `fase` (texto) — colunas persistidas em
`Job` pela migration `20261127120000_job_progresso`. A lista devolve os jobs em
andamento e os que terminaram com erro; um job que sumiu da lista terminou com
sucesso (é assim que o renderer detecta a conclusão).

O tipo do job `roteiro` foi acrescentado pela prova 10.

### 6.15 Exportação

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `exports.status` | `GET /projects/:id/export` | `{ projectId }` | `ExportResponse` | 15 s |
| `exports.render` | `POST /projects/:id/render` | `{ projectId }` | `ExportResponse` | **job** `render` |
| `exports.saveMp4` | `GET /projects/:id/export/mp4` | `{ projectId }` | `{ savedPath }` | streaming |
| `exports.saveZip` | `GET /projects/:id/export/zip` | `{ projectId }` | `{ savedPath }` | streaming |

**Estado no Desktop (prova 16):** a família existe com o prefixo `video.*` no
preload (ver §6.18): a etapa 9 tem mais que a exportação — os **ajustes** do
vídeo (movimento de câmera e legendas) moram no mesmo canal do `PATCH
/projects/:id`. Os dois downloads abrem o `showSaveDialog` no Main e escrevem
o binário **do stream direto para o disco** (`fetchToFile`) — o renderer não
recebe bytes nem URL, e um vídeo de vários minutos não passa pela memória.

### 6.16 Importação de projeto

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `imports.preview` | `POST /projects/import/preview` | `{ token }` | `ImportPreviewResponse` | 300 s |
| `imports.confirm` | `POST /projects/import` | `{ token }` | `ImportProjectResponse` | 300 s |

O token de ZIP é consumido em `preview` **e** em `confirm` — ou seja, `files.pick` é chamado uma vez e o Main guarda o arquivo até o confirmar (TTL 10 min). Se o usuário cancelar, `files.release({ token })`.

> **Fora do Desktop (prova 16):** a importação de projeto não foi portada. O
> app web tem a tela; o Desktop não. A etapa 9 **exporta** o ZIP (e a prova
> conferiu o conteúdo: imagens, áudios, `legendas.srt`, `tempos.json`, música e
> `projeto.json`, sem chave de API), mas **reabrir** esse pacote por dentro do
> app continua pendente.

### 6.17 Configurações de IA

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `settings.get` | `GET /settings/ai` | — | `AiSettingsDto` | 15 s |
| `settings.update` | `PUT /settings/ai/:provedor` | `{ provedor, modeloTexto?, modeloImagem?, apiKey?, limparChave?, restaurarEnv? }` | `{ settings: AiSettingsDto, restartRequired: boolean }` | 30 s |
| `settings.test` | `POST /settings/ai/testar` | `{ provedor }` | `{ ok: boolean, latenciaMs: number, modelo?: string }` | 60 s |

### 6.18 Vídeo (etapa 9)

> O contrato original (§6.15) chamava esta família de `exports.*`. No Desktop
> os canais são `video.*`, porque a etapa 9 tem mais que a exportação: os
> **ajustes** do vídeo (movimento de câmera e legendas) são gravados no mesmo
> projeto e via o mesmo canal.

| Canal | HTTP | Entrada | Saída | T |
|---|---|---|---|---|
| `video.status` | `GET /projects/:id/export` | `{ projectId }` | `ExportResponse` | 15 s |
| `video.render` | `POST /projects/:id/render` | `{ projectId }` | `ExportResponse` | **job** `render` |
| `video.settings` | `PATCH /projects/:id` | `{ projectId, input }` | `ProjectDto` | 15 s |
| `video.downloadMp4` | `GET /projects/:id/export/mp4` | `{ projectId }` | `{ cancelado, caminho, bytes }` | streaming |
| `video.downloadZip` | `GET /projects/:id/export/zip` | `{ projectId }` | `{ cancelado, caminho, bytes }` | streaming |

**Estado no Desktop (prova 16):** os cinco canais implementados e exercitados
no build empacotado — com narração, o MP4 real foi montado (H.264 + AAC), com
a música mixada e as legendas queimadas, e baixado para o disco; sem narração,
a tela avisa **quais cenas** faltam e o botão de montar fica travado.

`video.settings` grava `efeitoCamera`, `legendasAtivas`, `legendaTamanho`,
`legendaPosicao`, `legendaEstilo`, `legendaFonte` e `legendaCor` — o schema é
validado com Zod no Main (`videoSettingsSchema`), e o renderer grava no blur
(autosave), como nas outras etapas.

Os downloads devolvem `{ cancelado: true }` quando o usuário fecha o diálogo —
cancelar **não** é erro.

## 7. Segredos (D8 aplicado ao contrato)

O backend hoje grava a chave em `Setting.valor` **em texto puro**. O contrato **não** pode mandar `apiKey` para lá.

Fluxo definido:

1. `settings.update` recebe `apiKey` no Main.
2. Main cifra com `safeStorage` e grava em `userData/config/secrets.enc` (mapa `provedor → chave`).
3. Main reinicia o `utilityProcess` injetando as chaves como variáveis de ambiente (`GEMINI_API_KEY`, `FISH_API_KEY`, …).
4. Modelos não secretos continuam indo para o SQLite via API.
5. `limparChave`/`restaurarEnv` removem do arquivo cifrado e reiniciam.
6. A tela recebe só `{ resumo: 'AIza…xyz4', origem: 'env' }` — o `SettingsService` já faz esse resumo.

Consequência de UX: trocar chave reinicia o backend (~1–2 s). `restartRequired: true` permite mostrar "aplicando…" sem fingir que foi instantâneo.

**Proibido:** `apiKey` em log, em `localStorage`, no ZIP, no diagnóstico exportado, ou em mensagem de erro.

## 8. Timeouts, retry e cancelamento

| Classe | Timeout | Retry automático |
|---|---|---|
| CRUD local | 15 s | 1× em `BACKEND_DOWN` |
| IA síncrona | 120–300 s (tabela) | não (custa dinheiro) |
| Job (enqueue) | 30 s | 1× |
| Mídia | 60 s | 1× |
| Download/render | sem timeout | não |

**Cancelamento:** não existe endpoint de cancelamento no backend. Em v1, cancelar significa apenas parar de acompanhar e descartar o resultado; o job continua. O botão deve dizer "parar de acompanhar", não "cancelar" — mentir aqui é pior que não ter o recurso. Implementação real exige `POST /jobs/:jobId/cancel` + `AbortController` no handler (§9).

## 9. Lacunas que exigem mudança no backend

| # | Lacuna | Impacto | Correção proposta | Estado |
|---|---|---|---|---|
| 1 | `prompts.md` embute URL `127.0.0.1:<porta>` | arquivo exportado com link inútil | aceitar `?baseUrl=` ou reescrever no Main | ✅ **resolvida no Main** (prova 12): a URL é reescrita para caminho relativo e a imagem é salva ao lado do `.md` |
| 2 | `Job` sem `progresso`/`fase` | evento só reporta status | colunas + emissão no `JobsService` | ✅ **resolvida** (prova 10) |
| 3 | Sem cancelamento de job | botão vira "parar de acompanhar" | rota + `AbortController` | ⏳ aberta |
| 4 | Chave de IA em texto no SQLite | viola D8 | mover para `safeStorage` + env | ✅ resolvida no Main (rota antiga inerte) |
| 5 | `scenes.generate` síncrono (até minutos) | risco de timeout e UI travada | converter em job `roteiro` | ✅ **resolvida** (prova 10) |
| 6 | `ExportResponse.progresso` só em memória | some se o backend reiniciar | persistir no `Job` | ⏳ aberta — na etapa 9 o polling do `video.status` mostra o percentual, mas ele não sobrevive a um reinício do backend no meio do render |
| 7 | `GET /export/zip` monta o ZIP em memória/stream | download longo sem progresso | emitir progresso por cena | ⏳ aberta — no Desktop o Main já escreve **do stream direto para o disco** (sem `Buffer` no renderer), mas o backend ainda monta o ZIP inteiro antes de responder |
| 8 | Sem evento `jobs:changed` | o renderer faz polling de 1,5 s | emitir push do Main para o renderer | ⏳ aberta |
| 9 | A etapa 7 nasce de um endpoint que chama a IA de texto | sem chave, não há onde enviar a primeira thumbnail | rota `POST /projects/:id/thumbnails/manual` que cria as quatro variações sem IA (adição compatível) | ✅ **resolvida** (prova 14) |
| 10 | Os capítulos só nascem de um endpoint que chama a IA de texto | sem chave, a etapa 8 fica sem capítulos — e o YouTube só mostra com 3 ou mais | rota `POST /projects/:id/description/chapters` que expõe o cálculo que já existia (linha do tempo real + narração da cena) | ✅ **resolvida** (prova 15) |

Nenhuma dessas impede a Fase 3. A de nº 4 era **obrigatória** antes de considerar as Configurações "prontas" e a de nº 1, antes de considerar a etapa 5 — as duas estão resolvidas (provas 9 e 12).

## 10. Esqueleto do preload

```ts
const api = {
  diag: { status: () => invoke('diag.status'), openLogs: () => invoke('diag.openLogs') },
  projects: {
    list: () => invoke('projects.list'),
    get: (projectId: string) => invoke('projects.get', { projectId }),
    create: (input: CreateProjectInput) => invoke('projects.create', { input }),
    update: (projectId: string, input: UpdateProjectInput) => invoke('projects.update', { projectId, input }),
    remove: (projectId: string) => invoke('projects.remove', { projectId }),
  },
  scenes: { /* … */ },
  files: { pick: (opts) => invoke('files.pick', opts) },
  // …
  on: {
    jobsChanged: (cb: (p: JobsChanged) => void) => subscribe('jobs:changed', cb),
    exportProgress: (cb: (p: ExportProgress) => void) => subscribe('export:progress', cb),
    backendState: (cb: (p: BackendState) => void) => subscribe('backend:state', cb),
  },
};
```

`invoke` é interno do preload; o renderer só vê `window.youstudio`. Nenhum canal é construído por string no renderer.

## 11. Checklist de aceite do contrato

- [ ] Todo canal tem schema Zod de entrada **no Main** e teste de rejeição.
- [ ] Nenhum canal aceita caminho de arquivo; só `token`.
- [ ] Nenhuma resposta contém `apiKey`, porta ou token.
- [ ] Erros de IA chegam como `PROVIDER_UNAVAILABLE` com mensagem em pt-BR.
- [ ] `retryable` reflete a tabela de códigos.
- [ ] Eventos param de pollar quando não há assinante.
- [ ] Downloads sempre via `dialog.showSaveDialog`; cancelar retorna `savedPath: null`.
- [ ] `mediaUrl` sempre com `v=` e cache invalidado.

## 12. Estado de implementação

| Item | Estado |
|---|---|
| Envelope `Result<T>` + `AppError` + mapeamento HTTP | ✅ `apps/desktop/src/main/result.ts` |
| `projects.list` / `create` / `get` / `update` / `advance` / `duplicate` / `remove` | ✅ `apps/desktop/src/main/ipc.ts` |
| `titles.list` / `generate` / `update` / `useIdeia` / `select` | ✅ |
| `scenes.list` / `generate` / `add` / `reorder` / `update` / `remove` / `regenerate` | ✅ |
| `script.import` / `prompt` / `export` | ✅ |
| `editorial.status` / `review` / `accept` / `reject` | ✅ |
| `jobs.list` | ✅ (polling de 1,5 s) |
| `jobs.retry` | ✅ (re-enfileira o job que falhou) |
| `narration.get` / `generate` / `approve` / `generateScene` / `approveScene` | ✅ (prova 11) |
| `narration.versions` / `useVersion` | ✅ (prova 11) |
| Áudio de narração (amostra, cena, versão) | ✅ via `media.fetch` (`narration-sample`, `scene-audio`, `scene-version-audio`) |
| `images.get` / `updateStyle` / `verify` / `approve` | ✅ (prova 12) |
| `images.uploadScene` (individual e **em lote** por pasta) | ✅ (prova 12) — diálogo nativo no Main; `null` = cancelado |
| `images.exportPrompts` (`.md` completo e enxuto) | ✅ (prova 12) — URLs reescritas e imagens ao lado |
| `images.generate` / `images.generateScene` | ⛔ fora do Desktop: a imagem é criada fora do app e enviada |
| `visual.list` / `create` / `update` / `remove` / `upload` | ✅ (prova 12) — `create` com `gerar: false` |
| `visual.regenerate` | ⛔ fora do Desktop (mesma razão do `images.generate`) |
| Imagem de cena e de elemento visual | ✅ via `media.fetch` (`scene-image`, `visual`) |
| `settings.updateFish` (chave, voz e modelo do Fish Audio) | ✅ (cofre do sistema) |
| `files.pickMarkdown` / `files.confirm` / `files.saveText` | ✅ (`apps/desktop/src/main/files.ts`) |
| `settings.get` / `update` / `updateFish` / `test` | ✅ (chave no cofre, não no SQLite) |
| `secrets.status` / `secrets.test` | ✅ |
| `youstudio-media://` com Range e bloqueio de traversal | ✅ `media-protocol.ts` + `media-cache.ts` |
| `media.fetch` com união discriminada | ✅ |
| CSP com `youstudio-media:` em `img-src`, `media-src`, `connect-src` | ✅ |
| `diag.status.ffmpeg` (origem, versão, filtros/encoders faltantes) | ✅ (prova 8) |
| Fontes empacotadas + `fonts.conf` gerado no boot | ✅ (prova 8) |
| FFmpeg empacotado no pacote | ⏳ pronto no `extraResources`, **depende do gate GPL** |
| `files.pick` + token de upload (importação de projeto ZIP) | ⏳ pendente (diálogo nativo) |
| Downloads de mídia com `showSaveDialog` | ⏳ pendente (o `.md` do roteiro já usa) |
| Evento `jobs:changed` (push) | ⏳ pendente — hoje o renderer faz polling de `jobs.list` |
| Evento `export:progress` | ⏳ pendente |
| Segredos em `safeStorage` + env no restart | ✅ no Main; o backend ainda tem a rota antiga (inércia) |
| `tags.get` / `generate` / `save` | ✅ (prova 13) — gravações serializadas na tela |
| `thumbnails.get` / `generate` / `manual` / `update` / `select` / `upload` | ✅ (prova 14) — upload por diálogo nativo; `null` = cancelado; escritas serializadas na tela |
| `thumbnails.download` (binário com `showSaveDialog`) | ✅ (prova 14) — o Main busca o binário e o SO escolhe o destino |
| `thumbnails.regenerate` | ⛔ fora do Desktop (mesma razão do `images.generate`: a imagem é criada fora do app) |
| Imagem da thumbnail | ✅ via `media.fetch` (`thumbnail`) |
| `description.get` / `generate` / `chapters` / `save` | ✅ (prova 15) — capítulos sem IA (linha do tempo real); escrita serializada na tela |
| `video.status` / `render` / `settings` / `downloadMp4` / `downloadZip` | ✅ (prova 16) — MP4 montado de verdade; download do stream direto para o disco |
| `quality.review` / `audio` / `captions` | ✅ (prova 16) — a prévia da mixagem sai pelo protocolo `youstudio-media://` |
| `music.get` / `upload` / `useLibrary` / `configure` / `remove` | ✅ (prova 16) — diálogo nativo no Main; a pasta da biblioteca não sai do Main |
| `files.openMusicLibrary` | ✅ (prova 16) — `shell.openPath` no Main |
| Canais de importação de projeto (`imports.preview` / `imports.confirm`) | ⏳ fora do Desktop: a tela de importação não foi portada (o ZIP é exportado, não reaberto) |

O renderer já consome o envelope: um helper `unwrap<T>()` transforma `Result<T>` em dado ou exceção tipada com `code` e `retryable`.

### 12.1 Adaptaciones que o contrato ganhou com a execução

| Tema | Onde | Como ficou |
|---|---|---|
| **Segredos** | §7 | O backend ainda tem `PUT /settings/ai/:provedor` aceitando `apiKey` (grava no SQLite). No Desktop o Main **intercepta** o campo: cifra com `safeStorage`, grava em `userData/config/secrets.enc` e reinicia o `utilityProcess` com a chave injetada por `env`. O `apiKey` nunca chega ao banco. O canal `settings.update` devolve `restartRequired: true` para a UI poder avisar que o serviço local reiniciou. |
| **Origem da chave** | §6.17 | O backend só conhece `env`/`salvo`/`nenhuma` olhando o SQLite. No Desktop quem sabe a origem real é o Main: se a chave está no cofre, a origem devolvida é `salvo`, com o resumo (`AIza…xyz4`) calculado localmente. |
| **Telas de etapa** | §6 | As telas chamam `projects.get` e `titles.list` pelo mesmo envelope. O `site-header` e o trilho de etapas não fazem `fetch`: não há URL de API no renderer. |
| **Rotas** | §2 | No renderer o roteador é `HashRouter` (o app é carregado por `file://`, onde o History API não tem servidor). O `pathname` do navegador é o **caminho do arquivo** — usar `history.replaceState` com ele apaga a rota. Use sempre `navigate({ pathname, search }, { replace: true })`. |
| **Geração de roteiro virou job** | §6.4 | O endpoint `POST /script/generate` não segura mais a conexão: enfileira um job do tipo `roteiro` e responde com `{ job }`. O progresso real fica em `Job.progresso` (0–100) e `Job.fase` (texto). A migration `20261127120000_job_progresso` adiciona as duas colunas. |
| **Arquivos passam pelo Main** | §5 | O renderer nunca recebe um caminho de arquivo. `files.pickMarkdown` devolve o **conteúdo**; `script.export` e `files.saveText` abrem `showSaveDialog` no Main e devolvem só `{ cancelado, caminho }`. |
| **Decisões destrutivas são do sistema operacional** | §2 | `window.confirm` não é usado: `files.confirm` abre `dialog.showMessageBox` no Main. O renderer pede, o SO pergunta. |
| **Fila observada por polling** | §3 | `jobs.list` é polled a cada 1,5 s pelo hook `useAcompanhamentoJobs` enquanto há job ativo. O evento push `jobs:changed` continua pendente. |
| **O diagnóstico fala do FFmpeg** | §6.1 | `GET /health` devolve o status do localizador (origem, versão, o que falta) e o Main o repassa em `diag:status`. O renderer não pergunta "existe um ffmpeg?" ao sistema: ele pergunta ao backend, que já validou o binário. |
| **A fonte é resolvida pelo `fontconfig` do app** | §4 | O Main gera `userData/config/fonts/fonts.conf` no boot e passa `FONTCONFIG_FILE`/`FONTCONFIG_PATH` por `env` ao backend. O caminho é absoluto e muda a cada instalação — por isso o arquivo é gerado, não empacotado. |
| **Gerar títulos não apaga uma escolha recente** | §6.3 | `titles.generate` só limpa `tituloEscolhido` se ele **não mudou** desde o início da geração (comparação no `updateMany`). A tela relê o projeto depois de gerar. |
| **Upload de imagem é um diálogo nativo, não um `input type=file`** | §6.6 | O Electron não tem `webkitdirectory`. O Main abre `showOpenDialog` (arquivo ou **pasta**), valida a **assinatura** do arquivo (PNG/JPEG/WebP) e o limite de 10 MB, e só então envia. `null` = o usuário cancelou, e isso **não** é erro. |
| **O arquivo exportado precisa abrir fora do app** | §6.6 | O Markdown do backend embute `http://127.0.0.1:<porta>/scenes/<id>/image`. O Main baixa a imagem, salva em `imagens/cena-00N.<ext>` ao lado do `.md` e reescreve a URL para caminho relativo. |
| **Uma feature flag pode mudar o comportamento sem quebrar o app web** | §6.11 | `CreateVisualAssetInput.gerar` (opcional, padrão `true`) faz o `POST /projects/:id/visual` não enfileirar o job de imagem. O app web não manda a flag e continua gerando pela IA. |
| **Uma etapa precisa existir sem IA** | §6.8 | `POST /projects/:id/thumbnails/manual` cria as quatro variações sem chamar o modelo (adição compatível: o app web segue usando `/generate`). Sem isso, a etapa 7 dependia da IA de texto para ter onde enviar a imagem. |
| **Download de mídia é um canal do Main, não um link** | §6.8 | `thumbnails.download` busca o binário com `fetchBinary` e abre o `showSaveDialog`; o renderer só sugere o nome (normalizado no Main) e recebe o caminho final. |
| **Resposta que traz a lista inteira precisa de fila na tela** | §6.8 | `thumbnails.update`, `thumbnails.select` e `thumbnails.upload` devolvem as quatro variações; duas respostas fora de ordem mostravam um estado velho. A tela serializa as escritas — uma por vez, cada resposta aplicada na ordem. |
| **Feature que já existe no backend só precisa ser exposta** | §6.9 | Os capítulos eram calculados sem IA desde sempre (a linha do tempo real), mas só saíam pelo `/generate`. A rota `/description/chapters` expõe o cálculo existente — sem reimplementar regra nenhuma. |
| **Lista que a plataforma destino não aceita precisa de aviso** | §6.9 | Cada capítulo começa no início de uma cena; com poucas cenas a lista fica com menos de 3 itens e o YouTube não os mostra. A tela avisa em vez de mostrar uma lista que parece pronta. |
| **Arquivo grande não passa pelo renderer** | §6.18 | O MP4 e o ZIP são escritos pelo Main **do stream direto para o disco** (`fetchToFile`): um `Buffer` de dezenas de MB no renderer estoura a memória, e um link com a URL da API expõe porta e token. O `showSaveDialog` decide o destino; o nome sugerido do MP4 é o título do projeto. |
| **Caminho do computador não é payload de renderer** | §6.12 | `MusicResponse.biblioteca.pasta` é um caminho absoluto: o Main remove o campo antes de responder (`semPastaBiblioteca`) e quem abre a pasta é o Main (`shell.openPath`). |
| **A tela precisa da dependência externa antes de o usuário esperar por ela** | §6.1, §6.18 | A montagem depende do FFmpeg. A tela pergunta ao backend (`diag.ffmpeg`) e mostra o aviso (com a origem do binário quando ele existe) — esperar minutos para ver o render falhar é desperdício. |
| **O estado do projeto no trilho precisa ser recarigado** | §6.2 | O avanço de etapa acontece no banco, na etapa anterior: o layout do projeto recarrega o contexto **em segundo plano** ao trocar de rota, sem desmontar a etapa que o usuário está preenchendo. |

## 13. Regras que a prova 9 consolidou

- Toda tela que salva por requisição precisa de um caminho **sem IA** para ser verificável em máquina sem provedor (ex.: "Usar este título").
- Funções passadas por `props`/contexto para efeitos do React precisam de **identidade estável** — recriá-las a cada render cria laço de salvamento.
- Recarregar dados de contexto **não pode desmontar** a subtree que o usuário está preenchendo; o esqueleto de carga é só para a primeira renderização.
- `eval` e `new Function` estão bloqueados pela CSP de produção: o smoke que verifica a UI faz polling por `executeJavaScript` com expressões simples, do lado do Main.

## 14. Regras que a prova 10 consolidou

- **Trabalho demorado vira job.** Uma requisição que segura a conexão por minutos (geração de roteiro, narração, imagens) não pode viver no contrato HTTP do renderer: enfileira, responde na hora e expõe progresso.
- **Progresso é dado persistido, não memória.** `progresso` e `fase` são colunas do `Job`: se o app fechar no meio, o estado continua lá. (O `ExportResponse.progresso` do app web ainda é só em memória — lacuna em §9.)
- **O renderer acompanha a fila pelo mesmo contrato** (`jobs.list`), sem conhecer a porta nem o token do backend. O hook encapsula o intervalo de 1,5 s e a guarda de "vivo" para não setar estado depois do desmonte.
- **Importar é substituir, e isso é destrutivo.** O Main pergunta ao usuário antes de trocar as cenas (áudios e imagens são descartados) — e a pergunta sai no diálogo do sistema operacional.
- **O `blur` é o gatilho do autosave, mas o harness não o produz.** Em janela oculta o Chromium não emite `focusout`; o smoke emite o evento explicitamente. O código da aplicação não muda por causa do harness — mas a prova precisa saber a diferença.
- **Erro de IA é conteúdo de tela, não log.** Sem chave, o job falha e a tela mostra "O modelo GEMINI_MODEL_TEXT não está configurado" — traduzido, sem URL, sem JSON cru. O log técnico fica no backend.

## 15. Regras que a prova 8 e o teste real de IA consolidaram

- **Dependência nativa é verificada antes de ser usada, não durante.** O FFmpeg é validado no boot (`-version` + filtros + encoders). Um binário incompleto é rejeitado com o nome do que falta, no Diagnóstico — não no meio do render.
- **A origem do binário faz parte do contrato.** `origem: 'override' | 'empacotado' | 'path'` diz ao usuário *qual* FFmpeg está em uso. Sem isso, "funciona aqui" e "funciona lá" são a mesma frase.
- **A fonte que o vídeo usou é verificável pelo log.** O `drawtext`/`libass` em `-loglevel verbose` imprime o caminho do arquivo de fonte usado. Conferir isso no log prova a fonte **empacotada** de verdade — inspeção visual não prova, e `fc-match` sozinho não prova que o FFmpeg usou.
- **Ausência de família no `fontconfig` não é erro.** O `libass` cai na fonte default em silêncio. A defesa é a regra `<match>` que resolve qualquer família para a Noto empacotada.
- **Configuração com caminho absoluto é gerada no boot.** O `fonts.conf` depende do caminho da instalação; um arquivo estático no pacote quebraria em toda reinstalação.
- **O `userData` é resolvido antes do lock de instância única.** O lock do Chromium mora no `userData`: pedir o lock antes do `setPath` põe o lock no diretório padrão e faz um perfil copiado sair em 0,1 s sem fazer nada.
- **A geração real é o teste que vale.** O caminho sem chave (importar roteiro colado) prova a integração; o caminho **com** chave prova o produto. Os dois precisam passar, e a falha sem chave precisa ser uma mensagem de tela honesta.
- **Uma escolha feita durante uma geração é mais nova que a geração.** Operações que limpam estado derivado (como `tituloEscolhido`) precisam comparar com o valor do início da operação antes de apagar.

## 16. Regras que a prova 11 consolidou

- **Áudio no renderer passa pelo protocolo, nunca pela porta do backend.** O `<audio>` aponta para `youstudio-media://cache/<hash>.wav`, obtido por `media.fetch`; o renderer não conhece `localhost`, a porta nem o token. O protocolo já respondia `206` com `content-range` (prova 6), então o *seek* de áudio é o mesmo caminho que o de vídeo usará quando o MP4 montado for servido pelo protocolo.
- **A origem da chave tem duas faces: cofre e ambiente.** O Main olha os dois e informa qual é (`origem: 'cofre' | 'ambiente'`). Se a tela só olhar o cofre, uma chave vinda do ambiente funciona mas a UI afirma que nada está configurado e desabilita o botão — o pior dos dois mundos.
- **A mensagem de erro precisa saber em que ambiente está.** O backend responde "configure `FISH_API_KEY` em `apps/api/.env`" — caminho que não existe no produto instalado. Com `DESKTOP_MODE=1` a resposta passa a ser "em Configurações → Voz (Fish Audio)", que é o caminho real.
- **A fila precisa ser vista antes de ser considerada terminada.** O clique apenas agenda o pedido; a fila nasce depois. Sem esperar o job aparecer, uma fila ainda vazia é lida como sucesso — foi o que escondeu uma falha real na primeira rodada do smoke.
- **Uma versão antiga de áudio é conteúdo, não gambiarra.** `audioVersions` devolve as versões guardadas; `useVersion` volta a usar uma delas e **perde a aprovação** da cena (o status volta para `gerado`). O renderer não decide isso: quem decide é o backend, e a tela só reflete.
- **O player é o mesmo componente para cena, versão e amostra.** Um único `audio-player.tsx` com `versao` como cache-buster — trocar de versão troca a URL, sem estado paralelo no renderer.
- **O gate de avanço é o do produto.** Avançar de `narracao` só é permitido com todas as cenas com áudio atual; `POST /projects/:id/advance` leva a `etapaAtual = 'imagens'`, que ainda avisa na tela que a etapa 5 não foi portada.

## 17. Regras que a prova 12 consolidou

- **A escolha do arquivo é do sistema operacional, e o cancelamento não é erro.** `showOpenDialog` devolvendo `cancelado` devolve `null` no envelope de sucesso: a tela não mostra erro e não inventa nada.
- **A extensão do arquivo não é prova do tipo.** O Main lê os **magic bytes** (assinatura) e decide entre PNG, JPEG e WebP; um `.png` que não é PNG é recusado com a mensagem certa. O limite de 10 MB é conferido antes de qualquer ida à API.
- **Upload em lote associando pelo nome.** O número no nome do arquivo (`cena-001.png`, `001.png`) diz a cena; um arquivo sem número reconhecível vira **problema** listado na tela, não erro do lote — e a cena que já recebeu imagem não é sobrescrita.
- **O `versaoMidia` é o cache-buster da miniatura.** Trocar a imagem da cena sobe o contador; o componente de imagem usa esse valor na dependência do `media.fetch` para buscar o binário novo.
- **Exportar é reescrever.** O Markdown que sai do backend aponta para a API local; o que o usuário guarda tem que apontar para o **arquivo ao lado**. Sem isso, o `.md` do app web é inútil no Desktop.
- **Verificação que precisa de IA não pode travar a etapa.** O job `verificacao` é uma **conferência**, não um gate: se o provedor recusa, a tela mostra o motivo e o "Aprovar e continuar" continua liberado (o gate é o do produto: todas as cenas com imagem atual).
- **Um fluxo sem IA é o que torna a etapa verificável.** A etapa 5 não tem geração de imagem por IA no Desktop; por isso ela é provada **inteira** numa máquina sem provedor configurado — só a conferência final falha, honestamente.
- **Mudança de backend compatível com o app web.** A flag `gerar: false` no `POST /projects/:id/visual` só muda o comportamento **quando é enviada**; o app web continua com o padrão (gera pela IA).

## 18. Regras que a prova 13 consolidou

- **Escrita que regrava a lista inteira não pode ser concorrente.** O backend substitui as tags do projeto (`deleteMany` + `createMany`). Dois `PUT` no ar ao mesmo tempo fazem **a que commitar por último vencer** — e a ordem de chegada não é a ordem de commit. A tela serializa as gravações em uma fila.
- **Resposta velha não pode sobrescrever estado novo.** Cada requisição carrega um número; só a mais recente pode mexer na lista exibida. Sem isso, a resposta da primeira gravação voltava depois e desfazia a segunda edição.
- **O estado otimista da tela não é o fato persistido.** A tela mostra a tag antes da resposta do servidor (é o que dá sensação de instantaneous). A prova, por isso, confere o **banco** — e espera a persistência, em vez de confiar no DOM.
- **O limite tem duas camadas, e a de cima é a que importa.** O backend recusa uma lista acima de 500 caracteres; a tela barra **antes** de enviar, com mensagem que aponta a regra ("Essa tag passaria do limite de 500 caracteres"). O campo continua com o texto, para a pessoa poder encurtar — como no app web.
- **Falha de geração não apaga o trabalho manual.** Sem provedor, o botão "Gerar tags" falha e a tela mostra o motivo; as tags digitadas continuam lá (`tagsDepoisDaGeracao: 2`).
- **O contador é o do YouTube Studio.** `totalCaracteresTags` conta as tags **separadas por vírgula** — o mesmo cálculo do produto — e o backend e a tela usam a mesma função do `packages/shared`.
- **A etapa seguinte ainda não portada precisa dizer isso.** O avanço da etapa 7 leva para `descricao`, e a tela mostra a mensagem de etapa ainda não portada — sem tela de mentira.

## 19. Regras que a prova 14 consolidou

- **A etapa precisa existir sem IA.** A etapa 7 nascia de `POST /projects/:id/thumbnails/generate`, que chama o modelo de **texto**: sem chave, não havia nem um espaço para enviar a primeira thumbnail. `POST /projects/:id/thumbnails/manual` (adição compatível) cria as quatro variações sem IA; o app web segue usando `/generate`.
- **Prompt com texto vazio é prompt contraditório.** `promptThumbnail` pedia "texto grande e legível …: \"\"" e a IA inventava palavras. Sem texto definido, o prompt pede imagem **sem texto**.
- **Resposta que traz a lista inteira precisa de fila na tela.** Quase toda escrita da etapa (`update`, `select`, `upload`) devolve as **quatro** variações. Duas respostas fora de ordem mostravam um estado velho — o blur que salvava o texto voltava depois do upload e sumia com a miniatura. A tela serializa as escritas: uma requisição por vez, cada resposta aplicada na ordem em que a escrita aconteceu.
- **Download de mídia é um canal do Main, não um link.** No app web é um `<a download>` com a URL da API; no Desktop o Main busca o binário (`fetchBinary`) e o `showSaveDialog` decide onde o arquivo vai. O renderer sugere o nome e o Main o normaliza (`nomeDeArquivo`) — separador ou caractere estranho não vira caminho.
- **O texto que aparece na arte é opcional.** A variação nasce com o texto vazio; quem escreve é a pessoa (autosave no blur, como no app web). O backend recusa texto com mais de 10 palavras, e a tela mostra o contador.
- **Gate mais estreito que o produto trava a etapa.** O gate da etapa 5 exigia "nenhum job em andamento", e a verificação imagem × narração é um job: com o provedor lento (180 s por tentativa), a etapa ficava trancada por minutos e nenhuma etapa depois dela avançava. O gate é o do **app web** (`tudoPronto` ignora a fila) e o do **backend** (`/images/approve` só olha as imagens): a verificação é um **aviso**, não um gate.
- **A etapa seguinte ainda não portada precisa dizer isso.** O avanço da etapa 7 leva para `descricao`, e a tela mostra a mensagem de etapa ainda não portada — sem tela de mentira.

## 20. Regras que a prova 15 consolidou

- **A etapa precisa existir sem IA.** Os capítulos nasciam dentro de `POST /projects/:id/description/generate`, que chama o modelo de **texto**: sem chave, a etapa 8 ficava sem capítulos — e o YouTube só mostra capítulos com 3 ou mais. `POST /projects/:id/description/chapters` (adição compatível) cria a lista sem IA; o app web segue usando `/generate`.
- **Antes de criar regra nova, veja se o backend já calcula.** Os tempos e os títulos de reserva dos capítulos já eram calculados pelo `/generate` (linha do tempo real + narração da cena). A rota nova só **expõe** esse cálculo — nenhuma regra foi reimplementada, e o app web não muda.
- **Resposta que reescreve o conteúdo precisa de fila na tela.** O `/generate` troca o texto da descrição **e** a lista de capítulos; o autosave no blur competindo com ele fazia uma resposta velha apagar o texto novo. A tela serializa as escritas: uma requisição por vez, cada resposta aplicada na ordem.
- **Texto longo é conteúdo, não arquivo.** A descrição é colada, não importada: não há diálogo nativo, não há upload e não há caminho de arquivo no renderer. O limite (5000 caracteres) é validado nos dois lados (Zod no Main, `updateDescSchema` no backend).
- **Lista que a plataforma destino não aceita é falha silenciosa.** Com poucas cenas, os capítulos ficam com menos de 3 itens e o YouTube não os mostra. A tela avisa ("o YouTube só mostra capítulos com 3 ou mais") em vez de mostrar uma lista que parece pronta.
- **A etapa seguinte ainda não portada precisa dizer isso.** O avanço da etapa 8 leva para `video` — que, na prova 16, passou a ser a tela **de verdade** (antes ela avisava que ainda não tinha sido portada, sem tela de mentira). A regra continua valendo para o que vier depois: a importação de projeto.

## 21. Regras que a prova 16 consolidou

- **A última etapa é a que junta as dependências.** A montagem precisa de narração e imagem em todas as cenas, do FFmpeg e (opcionalmente) da música. A tela tem que dizer **qual** delas falta: o `ExportResponse.faltando` traz o número das cenas, e o diagnóstico do FFmpeg diz se o binário existe e de onde veio. Um botão travado sem explicação é um botão travado sem explicação.
- **O download do arquivo final é do Main, do stream para o disco.** No app web é um `<a download>` com a URL da API; no Desktop, `fetchToFile` escreve o binário direto no arquivo escolhido pelo `showSaveDialog`. O renderer recebe só o caminho final e o tamanho — nunca bytes, nunca URL.
- **O caminho de um arquivo do computador não atravessa o IPC.** A música é escolhida por um diálogo nativo no Main; a pasta da biblioteca é removida da resposta pelo Main. Quem abre a pasta é o Main.
- **Cancelar o diálogo de download não é erro.** O canal devolve `{ cancelado: true }` e a tela não mostra alerta.
- **O botão de download depende do estado que a tela tem.** O "Baixar MP4" só aparece quando o *polling* traz o status de concluído; a prova clica no botão que está na tela, não no status que a API devolveu primeiro.
- **O valor gravado tem que ser o que o usuário mexeu.** Os controles de volume gravam no `onBlur`, mas o valor do *render* é o anterior quando o `input` e o `blur` chegam no mesmo instante: o valor fica em `ref`, atualizada no `onChange`.
- **O contexto do projeto precisa ser recarigado quando a rota muda.** O avanço de etapa é gravado no banco pela etapa anterior; sem recarregar, o trilho de etapas mostra o estado velho e a etapa atual aparece como bloqueada. A recarga é em segundo plano, para não desmontar o que está sendo escrito.
- **A prévia não é o arquivo final.** A prévia da etapa 9 é a simulação (imagens + Ken Burns + legendas desenhadas no renderer). O *seek* no MP4 montado continua dependendo de servir o arquivo pelo protocolo `youstudio-media://`.
