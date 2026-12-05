# 04 — BUILD-RUNTIME: decisões de empacotamento e runtime

> **Status:** proposta para aprovação. Este documento fecha as decisões que o `02-ESPECIFICACAO` deixou em aberto e que precisam existir **antes** do contrato IPC, porque o formato do IPC depende do transporte escolhido.
>
> **Regra deste documento:** toda decisão marcada como `[SPIKE]` só é considerada fechada depois de provada no build empacotado, não em `dev`.

## 1. Por que este documento vem antes do contrato IPC

O contrato IPC tem ~80 operações. O desenho de cada uma depende de três decisões de runtime:

| Decisão | Efeito no contrato IPC |
|---|---|
| Backend em processo separado com HTTP local | IPC vira proxy: precisa traduzir `HttpException` → `AppError` |
| Backend in-process | IPC chama serviços direto: não há tradução de status |
| Como mídia é servida ao renderer | Define se existe `mediaUrl` no contrato ou `Buffer` |

Escrever o contrato antes disso produz um documento que não casa com a implementação.

## 2. Decisões

### D1 — Tooling de build `[SPIKE]`

**Decisão:** `electron-vite` para main/preload/renderer + `electron-builder` para distribuição.

**Por quê:** `electron-vite` resolve os três alvos com um `vite.config.ts`, HMR no renderer e build separado do main (onde `import.meta.env` e `__dirname` se comportam de forma diferente). Evita montar três pipelines na mão.

**Configuração obrigatória:**
- `externalizeDepsPlugin()` no main — Prisma **não** pode ser bundlado (carrega engine nativa em runtime).
- CSP diferente por ambiente: `dev` libera `ws:` do HMR; `prod` sem `unsafe-eval` e sem `unsafe-inline`.
- `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` (já no doc 02).

**Não fazer:** Vite puro + scripts manuais de `tsc` para o main. Custa mais tempo do que economiza.

---

### D2 — Transporte do backend `[SPIKE]`

**Decisão:** NestJS em `utilityProcess.fork()` supervisionado pelo Main, com `app.listen(0, '127.0.0.1')` e token efêmero por sessão.

**Por quê `utilityProcess` e não `child_process` + `ELECTRON_RUN_AS_NODE`:**
- `utilityProcess` é API de primeira classe do Electron, com `postMessage`/`on('message')` para handshake, `stdout`/`stderr` capturados e `kill()` previsível.
- `ELECTRON_RUN_AS_NODE` funciona, mas no Windows exige cuidado com o binário e perde a supervisão nativa.
- In-process (Nest dentro do Main) foi descartado: o Express bloqueia o event loop do Main em uploads de 45 MB e render, e um crash do Nest derruba a janela.

**Handshake (o Main não pode adivinhar a porta):**
```ts
// api-process.ts (main)
const child = utilityProcess.fork(apiEntry, [], {
  serviceName: 'youstudio-api',
  stdio: 'pipe',
  env: { ...process.env, DATABASE_URL, STORAGE_LOCAL_DIR, API_TOKEN, NODE_ENV: 'production' },
});

const ready = await new Promise<{ port: number }>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('API não iniciou em 30s')), 30_000);
  child.on('message', (msg) => {
    if (msg?.type === 'ready') { clearTimeout(timer); resolve(msg); }
  });
  child.on('exit', (code) => reject(new Error(`API saiu com código ${code}`)));
});
```

O backend passa a emitir `process.parentPort.postMessage({ type: 'ready', port })` após `app.listen(0)`. **Nenhum log de porta é suficiente** — parsing de stdout é frágil e vaza a porta para os logs.

**Regras:**
- Bind exclusivo em `127.0.0.1`, nunca `0.0.0.0`.
- Token em header `x-youstudio-token`, comparado com `timingSafeEqual`.
- Health check com retry exponencial no Main antes de liberar a janela.
- `before-quit`: `child.kill()` + aguardar `exit` com timeout de 5s, depois `SIGKILL`.
- Se o processo morrer: reiniciar no máximo 3 vezes em 60s, depois mostrar tela de erro com "abrir logs".

---

### D3 — Prisma no Electron `[SPIKE]`

**Decisão:** `binaryTargets` explícitos + engine fora do asar + `PRISMA_QUERY_ENGINE_LIBRARY`.

**O problema real:** hoje o `generator` não declara `binaryTargets`, então o build gera apenas o engine da máquina de build (`libquery_engine-debian-openssl-3.0.x.so.node` — confirmado no repositório). Um instalador Windows empacotado no Linux **não abre o banco**.

**Configuração:**
```prisma
generator client {
  provider      = "prisma-client-js"
  binaryTargets = ["native", "windows", "darwin", "darwin-arm64", "debian-openssl-3.0.x"]
}
```

**Ponto favorável:** o engine do Prisma é um addon Node-API, portanto é ABI-estável entre versões de Node e de Electron. **Não é necessário `electron-rebuild` para o Prisma** (diferente de `better-sqlite3`, que não usamos).

**Empacotamento:**
- `asarUnpack` para `**/*.node` e para o diretório do engine.
- Definir `PRISMA_QUERY_ENGINE_LIBRARY` no env do `utilityProcess` apontando para `path.join(process.resourcesPath, 'api', 'node_modules', '.prisma', 'client', 'libquery_engine-<target>.node')`.
- Nunca depender de `node_modules` dentro do asar: engine é arquivo nativo e precisa estar desempacotado.

**Migrações no primeiro boot:**
- Não usar `prisma db push` em produção (perde histórico).
- Empacotar o CLI do Prisma junto ao backend e executar `migrate deploy` no startup, **após** backup do banco.
- Se a migração falhar: não abrir a janela, oferecer "restaurar backup" e "exportar diagnóstico".

---

### D4 — pnpm e empacotamento do monorepo `[SPIKE]`

**Decisão:** `.npmrc` com `node-linker=hoisted` e deploy do backend via `pnpm deploy`.

**Por quê:** o store do pnpm usa symlinks; `electron-builder` segue symlinks de forma inconsistente e o resultado é um instalador que funciona na máquina de build e quebra em outra. `hoisted` elimina a classe de bug.

**Pipeline:**
```bash
node scripts/deploy-api.mjs   # limpa deploy/api + pnpm deploy + Prisma Client
```
- `deploy/api` é autocontido (deps + `dist` + `prisma/migrations` + engine).
- **O passo de deploy é obrigatório:** o `postinstall` do `pnpm deploy` roda no diretório de origem e deixa o client no `node_modules` da raiz. Sem regenerar (com `cwd = deploy/api`), o pacote sai sem `.prisma/client` e falha só em runtime.
- O `pnpm deploy` **recusa uma pasta que não está vazia** (`ERR_PNPM_DEPLOY_DIR_NOT_EMPTY`): por isso o script limpa `deploy/api` antes. É o que faz `pnpm package` ser repetível — a segunda rodada do spike quebrava sem isso.
- `apps/api/package.json` declara `files: ["dist", "prisma/schema.prisma", "prisma/migrations"]` para não vazar `src`, `dev.db.bak-*` e tsconfigs.
- `electron-builder` → `extraResources: [{ from: 'deploy/api', to: 'api' }]`.
- `apiEntry` = `path.join(process.resourcesPath, 'api', 'dist', 'main.js')`.

**Critério de aceite:** instalar o artefato em uma máquina/VM limpa, sem Node, sem pnpm, sem `node_modules` do repositório.

---

### D5 — Streaming de mídia `[SPIKE]` — **a lacuna mais crítica**

**Decisão:** protocolo customizado `youstudio-media://` com suporte a Range, registrado no Main.

**O problema:** o renderer não conhece porta nem token, então `<audio src="http://127.0.0.1:...">` não existe. E `Buffer` por IPC é inviável para MP4 de 30 minutos (estoura memória do renderer).

**Implementação:**
```ts
// antes de app.whenReady()
protocol.registerSchemesAsPrivileged([{
  scheme: 'youstudio-media',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
}]);

// depois de app.whenReady()
protocol.handle('youstudio-media', async (request) => {
  const key = decodeURIComponent(new URL(request.url).pathname.slice(1));
  const file = storage.resolveKey(key);          // allowlist: rejeita traversal
  const { size } = await fs.promises.stat(file);
  const range = request.headers.get('Range');

  if (!range) {
    return new Response(createReadStream(file) as any, {
      headers: { 'Content-Type': mimeFor(key), 'Content-Length': String(size), 'Accept-Ranges': 'bytes' },
    });
  }

  const [startStr, endStr] = range.replace('bytes=', '').split('-');
  const start = Number(startStr || 0);
  const end = endStr ? Number(endStr) : size - 1;
  if (start >= size || end >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }

  return new Response(createReadStream(file, { start, end }) as any, {
    status: 206,
    headers: {
      'Content-Type': mimeFor(key),
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  });
});
```

**Consequências no contrato IPC:** operações que hoje devolvem URL HTTP passam a devolver `mediaUrl: 'youstudio-media://cache/<hash>?v=<versao>'`. Nada de base64.

**CSP:** `media-src 'self' youstudio-media:; img-src 'self' youstudio-media: data:; connect-src 'self' youstudio-media:;` — o `connect-src` é obrigatório porque o renderer busca o arquivo com `fetch` para ler o `Content-Range`; sem ele a própria CSP bloqueia a mídia.

**Segurança:** o handler resolve a chave contra a raiz do cache e rejeita qualquer caminho que escape dela (`resolve` + prefixo + `sep`), então não há leitura arbitrária de disco mesmo se o renderer for comprometido. A URL usa `host` fixo (`cache`), o que impede confusão entre esquema e caminho.

**Estado:** `[VALIDADO]` — o protocolo responde `200` com `accept-ranges: bytes`, `206` com `content-range` correto e `403` para tentativa de traversal. Ver `05-SPIKE-RESULTS.md`.

**Critério de aceite do spike:** `<video>` toca um MP4 de teste, **seek para o meio funciona** (prova que o 206 está correto), e uma chave `../../etc/passwd` é rejeitada.

---

### D6 — FFmpeg: decisão com gate jurídico

**Situação:** o pipeline precisa de `zoompan`, `crop`, `rotate`, `silencedetect`, `loudnorm`, `libass` e **encoder H.264**.

**O ponto que a doc anterior não enfrentou:** H.264 via `libx264` é **GPL**. Builds estáticos prontos (`ffmpeg-static`) habilitam GPL. Isso não é um detalhe de build, é uma decisão de licenciamento do produto.

**Decisão proposta (eficiência):** empacotar `ffmpeg-static` por plataforma/arquitetura, invocado **como executável separado** via `execFile` — nunca linkado ao app. A tese de "agregação" (programa separado, comunicação por linha de comando) é a prática comum da indústria, mas **exige parecer jurídico e inclusão de aviso de licença + oferta de código-fonte do FFmpeg**.

**Fallback (segurança máxima, pior UX):** detectar FFmpeg instalado pelo usuário e guiar a instalação. Zero risco de licença, mas no Windows isso é um bloqueio real de adoção.

**Regra:** a decisão final é `[GATE JURÍDICO]`, não técnica. Até lá, o `FfmpegLocator` deve suportar as duas origens (empacotado ou caminho do usuário), para que a escolha não trave o desenvolvimento.

**Localizador:**
```ts
// ordem: override do usuário → empacotado → PATH (dev)
const candidates = [
  settings.ffmpegPath,
  path.join(process.resourcesPath, 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'),
  'ffmpeg',
];
```
Sempre validar com `ffmpeg -version` e checar presença dos filtros/encoders antes de habilitar o botão de render.

**Nota do ambiente atual:** FFmpeg **não está instalado nesta máquina** (`ffmpeg -version` falha). O desenvolvimento da Fase 5 não começa sem resolver isso — é a prova prática de que "assumir PATH" não funciona.

---

### D7 — Fontes de legenda

**Decisão:** empacotar Noto Sans (normal/bold/italic) e apontar `FONTCONFIG_FILE`/`FONTCONFIG_PATH` para um `fonts.conf` próprio em `resources/fonts`.

**Por quê:** Noto Sans é **OFL**, redistribuição permitida com o arquivo de licença. Mas o `libass` usa `fontconfig`, que no Windows/macOS não existe por padrão. Sem `fonts.conf`, o libass **não falha** — ele cai na fonte default silenciosamente, e o vídeo sai com a legenda errada. É um bug que só aparece no artefato final.

**Critério de aceite:** render de 3s com legenda em cada SO e conferência visual da fonte.

---

### D8 — Segredos

**Decisão:** `safeStorage.encryptString` no Main; o SQLite guarda apenas `{ provedor, modelo, ciphertext, atualizadoEm }`.

**Regras:**
- `safeStorage.isEncryptionAvailable()` deve ser verificado no boot; se falso (Linux sem keyring), **avisar explicitamente** e não gravar em texto puro silenciosamente.
- Migração: ler as linhas atuais de `Setting` (texto puro), criptografar e **sobrescrever**; nunca exportar.
- O renderer recebe só `{ configurado: boolean, resumo: 'AIza…xyz4' }` — o `settings.service.ts` já faz esse resumo, então o comportamento é preservado.

---

## 3. Matriz de artefatos

| Alvo | Builder | Observação |
|---|---|---|
| Windows x64 | NSIS | `ffmpeg.exe`; engine `windows`; assinatura EV/OV |
| macOS arm64 | DMG | `darwin-arm64`; notarização; hardened runtime |
| macOS x64 | DMG | `darwin`; opcional conforme demanda |
| Linux x64 | AppImage + deb | `debian-openssl-3.0.x`; testar keyring |

Não empacotar arquiteturas não testadas. `arm64` no Windows fica fora até haver demanda.

---

## 4. Spike de validação — ordem e critério de saída

Executar nesta ordem. Cada item é binário: passa ou não passa.

| # | Prova | Critério de aceite | Precisa de FFmpeg? |
|---|---|---|---|
| 1 | `electron-vite` + `electron-builder` geram instalador vazio | app abre, CSP de prod ativa, sem `unsafe-eval` | Não |
| 2 | Prisma abre SQLite em `userData` no build empacotado | cria/lê projeto; DB fora da pasta de instalação | Não |
| 3 | `pnpm deploy` + `extraResources` | instalar em VM limpa e abrir o DB | Não |
| 4 | `utilityProcess` sobe o Nest com porta dinâmica | handshake `ready`, token obrigatório, `kill` limpo | Não |
| 5 | `migrate deploy` no primeiro boot | banco novo migrado; backup criado antes | Não |
| 6 | `youstudio-media://` com Range | seek no meio do vídeo; traversal rejeitado | Sim (vídeo de teste) |
| 7 | `safeStorage` | chave cifrada; resumo exibido; sem texto puro no DB | Não |
| 8 | `ffmpeg` empacotado + `fonts.conf` | render 3s com legenda na fonte correta, nos 3 SOs | Sim |
| 9 | Fatia vertical na UI real | criar projeto, editar, autosave, avançar etapa e persistir — dirigindo a tela, não a API | Não |
| 10 | Etapa 3 (roteiro) na UI real | importar roteiro sem IA, autosave no blur conferido no SQLite, gate de avanço, job de IA executado | Não |

**Gate:** itens 1–5 e 7 liberam o contrato IPC e a Fase 3. Itens 6 e 8 liberam a Fase 5. Os itens 9 e 10 são o que prova que a Fase 3 está **funcionando**, e não só esboçada: cada fatia vertical nova precisa de um caminho sem IA para ser verificável numa máquina sem provedor.

---

## 5. Estrutura resultante

```text
youstudio-desktop/
├── apps/
│   ├── desktop/
│   │   ├── src/main/
│   │   │   ├── index.ts            # lifecycle, janela, menus
│   │   │   ├── api-process.ts      # D2: utilityProcess + handshake
│   │   │   ├── media-protocol.ts   # D5: youstudio-media + Range
│   │   │   ├── secrets.ts          # D8: safeStorage
│   │   │   └── ipc/                # contrato (documento 05)
│   │   ├── src/preload/index.ts    # contextBridge allowlist
│   │   └── src/renderer/           # React + Router
│   └── api/                        # NestJS inalterado no domínio
├── deploy/api/                     # saída do pnpm deploy (gitignored)
├── resources/
│   ├── ffmpeg/<os>-<arch>/
│   └── fonts/ (Noto Sans + OFL.txt + fonts.conf)
├── electron-builder.yml
└── .npmrc                          # node-linker=hoisted
```

---

## 6. Riscos residuais

| Risco | Gatilho | Mitigação |
|---|---|---|
| GPL do FFmpeg | antes da distribuição | gate jurídico; fallback = FFmpeg do usuário |
| Prisma engine errado no instalado | instalação em SO diferente do build | matriz de `binaryTargets` + teste em VM por SO |
| pnpm/symlink quebra o pacote | `pnpm deploy` falhar | `node-linker=hoisted` desde o dia 1 |
| libass sem fontconfig | legenda com fonte errada | `FONTCONFIG_FILE` + aceite visual por SO |
| utilityProcess não encerra | app "fantasma" no gerenciador | timeout 5s → `SIGKILL`; teste de quit |
| `safeStorage` indisponível | Linux sem keyring | aviso explícito + fallback declarado |

---

## 7. O que este documento destrava

Com D2 e D5 fechadas, o contrato IPC passa a ter forma definida:

- transporte: proxy HTTP interno → precisa de `AppError` normalizado;
- mídia: `mediaUrl` em vez de `Buffer`/base64;
- progresso: eventos do Nest → `postMessage` → `webContents.send`;
- cancelamento: `AbortController` propagado do Main para a requisição HTTP.

O próximo artefato é o **`06-IPC-CONTRACT.md`**, gerado a partir dos controllers reais, com uma entrada por operação — já concluído e em execução.

---

## 8. Descobertas do spike (ver `05-SPIKE-RESULTS.md`)

As provas 1–7, 8, 9, 10, 11, 12, 13, 14 e 15 passaram no build empacotado. Oito ajustes foram necessários e ficam incorporados às decisões acima:

1. **D4 — `pnpm deploy` não gera o Prisma Client no pacote.** O `postinstall` roda no diretório de origem, então o client cai no `node_modules` da raiz. É obrigatório regenerar com `cwd = deploy/api` (`scripts/deploy-api.mjs`) e validar `deploy/api/node_modules/.prisma/client`. Sem isso, o app empacotado falha só em runtime.
2. **D1 — `electronVersion` precisa ser fixo** no `electron-builder.yml` quando `node-linker=hoisted`, porque o builder não encontra o módulo a partir de `apps/desktop`. A versão do `package.json` também deve ser exata, sem `^`.
3. **D1 — `executableName` explícito**, senão o binário herda o nome do pacote (`@ytdesktop`).
4. **D8 — `basic_text` deve contar como inseguro.** `safeStorage` pode "funcionar" sem cofre real no Linux; o código trata esse backend como indisponível.
5. **D5 — a CSP precisa de `youstudio-media:` em `connect-src`**, não só em `img-src`/`media-src`: o renderer lê o `Content-Range` com `fetch`, e sem essa diretiva a própria política bloqueia a mídia.
6. **D5 — o esquema precisa ser `standard`** para o `fetch` do renderer funcionar, e o `host` do URL precisa ser fixo (`cache`) para não haver confusão entre esquema e caminho.
7. **Lifecycle — `app.quit()` não interrompe a execução.** Quando o lock de instância única falha, o app precisa de `app.exit(0)`: com `quit` o boot continua, cria janela e registra handlers num processo que está encerrando.
8. **Lifecycle — `window-all-closed` precisa de exceção no modo de verificação**, senão o fechamento da janela de teste derruba o app e o backend junto.

Pendências de tamanho: `deploy/api` = 430 MB e `release/linux-unpacked` = 728 MB. Backlog de redução no documento de resultados.

### 8.1 Descobertas da prova 9 (interface)

A interface portada para o renderer (React + Vite + React Router) trouxe quatro problemas que só aparecem quando a UI é **usada**, não quando é compilada:

| Problema | Sintoma | Correção |
|---|---|---|
| `HashRouter` + `history.replaceState` | o `pathname` do navegador em `file://` é o caminho do arquivo; usá-lo apaga a rota | usar `navigate({ pathname, search }, { replace: true })` |
| Recarga de contexto desmonta a subtree | o autosave da etapa 1 desmontava o formulário a cada salvamento e o texto sumia | o esqueleto de carga vale só para a primeira renderização |
| Função recriada a cada render | `useEffect` do autosave entrava em laço (nova identidade → novo timeout → novo salvamento → novo render) | `useCallback` com dependências estáveis |
| CSP de produção bloqueia `eval` | o smoke que verificava a UI não conseguia esperar condições | polling do lado do Main, com `executeJavaScript` e expressões simples |

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.2.

### 8.2 Descobertas da prova 10 (roteiro na UI real)

A etapa 3 expôs um problema de **runtime** que a tela não expunha: a geração de
roteiro durava minutos dentro de uma requisição HTTP.

| Problema | Sintoma | Correção |
|---|---|---|
| Requisição síncrona longa | `POST /script/generate` segurava a conexão por minutos; no Desktop a tela trava e o app fica inútil | o endpoint **enfileira** um job e responde na hora; o trabalho pesado roda na fila |
| Progresso só no cliente | a UI não tinha como saber quanto já foi escrito | `Job.progresso` (0–100) + `Job.fase` (texto), colunas persistidas (migration `20261127120000_job_progresso`) |
| Sem push de evento | o renderer precisa saber quando o job termina | polling de `jobs.list` a cada 1,5 s (`useAcompanhamentoJobs`); o evento `jobs:changed` segue pendente (§6-IPC §9 nº 8) |
| Diálogo de confirmação no renderer | `window.confirm` no Electron vira diálogo do navegador, inconsistente entre SO's | `files:confirm` → `dialog.showMessageBox` no Main: quem pergunta é o sistema operacional |
| Caminho de arquivo no renderer | risco de o renderer receber um caminho arbitrário | o Main lê o arquivo (`files:pickMarkdown`) e devolve **só o conteúdo**; a exportação abre `showSaveDialog` no Main |

Três armadilhas do **harness** que valem para as próximas provas:

1. **Janela oculta não emite `blur`/`focusout`.** O Chromium troca o
   `document.activeElement`, mas eventos de foco só saem em janela focada. O
   smoke emite o `focusout` explicitamente — o código da aplicação (autosave no
   blur) é o do app web e não muda.
2. **`capturePage()` em janela oculta devolve o quadro velho.** A janela precisa
   estar visível (`showInactive()`) para o Chromium produzir quadro novo;
   `showInactive` mostra sem roubar o foco.
3. **A captura precisa de uma pausa depois da mudança de estado.** O quadro é
   pintado de forma assíncrona; sem a espera, a imagem sai com o estado
   anterior ao do DOM.

Regra que daí decorre: **toda etapa nova precisa de um caminho sem IA**
(importar/colar) para ser verificável numa máquina sem provedor — e a falha de
IA precisa aparecer na tela como texto traduzido, nunca como resultado falso.

### 8.3 Descobertas da prova 8 (FFmpeg + fontes) e do teste real de IA

A prova 8 não podia ser feita antes: o FFmpeg estava ausente da máquina e
não havia chave de IA salva. Com os dois resolvidos, o build empacotado
renderizou de verdade — e as decisões D6/D7 viraram código verificado.

#### 8.3.1 O FFmpeg não é "um binário no PATH"

O localizador (`apps/api/src/media/ffmpeg-locator.service.ts`) resolve o
binário em três origens, **nesta ordem**:

| Ordem | Origem | Quando |
|---|---|---|
| 1 | `YOUSTUDIO_FFMPEG_PATH` | o usuário escolheu um binário |
| 2 | `<resources>/ffmpeg/ffmpeg[.exe]` | binário empacotado |
| 3 | `ffmpeg` do `PATH` | instalação do sistema |

A ordem importa: o **override do usuário vem primeiro** — quem instala o
FFmpeg por fora tem a palavra final. O empacotado vem antes do `PATH` porque
o app precisa de um comportamento igual em qualquer máquina (e o binário
empacotado é validado como versão específica).

A validação não é "o arquivo existe": o binário precisa passar em `-version`
**e** ter os filtros e encoders que o pipeline usa:

- filtros: `zoompan`, `crop`, `rotate`, `silencedetect`, `loudnorm`, `ass`,
  `subtitles`, `drawtext`, `scale`;
- encoders: `libx264`, `aac`.

Um FFmpeg que exista mas não tenha o `libx264` é **rejeitado no boot**, com o
nome do que falta — não no meio do render, com o usuário esperando um vídeo
que não vai sair. O mesmo status aparece em `GET /health` e no canal
`diag:status`, ou seja, o Diagnóstico do Desktop consegue dizer *"falta o
encoder H.264"* antes de o usuário descobrir sozinho.

O parser das listas do FFmpeg precisou de um detalhe: `ffmpeg -filters` e
`ffmpeg -encoders` imprimem formatos diferentes (3 flags contra 6), e o nome
do item precisa **começar com letra minúscula** — senão as linhas de legenda
(`... = Copy`) seriam lidas como filtro.

#### 8.3.2 O `fonts.conf` é gerado, não empacotado

O `fonts.conf` **não** pode ser um arquivo estático no pacote: o caminho da
instalação varia (AppImage, `/opt`, `Program Files`), e um caminho embutido
quebraria em toda reinstalação. O Main o gera no boot em
`userData/config/fonts/fonts.conf`, com:

- `<dir>` = pasta das fontes empacotadas (Noto Sans, OFL — sem gate);
- `<cachedir>` = `userData/config/fontconfig-cache` (precisa ser gravável);
- duas regras `<match>` que fazem **qualquer** família pedida resolver para a
  Noto — inclusive uma família que não existe.

A última regra é a que impede o bug silencioso: o `libass` **não falha** quando
não acha a família, ele cai na fonte default. Sem a regra, o vídeo sai com a
legenda na fonte errada e ninguém percebe.

O backend recebe `FONTCONFIG_FILE` e `FONTCONFIG_PATH` por `env` no arranque
(`apps/desktop/src/main/api-process.ts`).

#### 8.3.3 Gate jurídico do FFmpeg — **ABERTO**

O binário do FFmpeg com `libx264` é **GPL**. Isso não é detalhe de
engenharia: é uma decisão de distribuição.

| Item | Situação |
|---|---|
| Código-fonte do FFmpeg | GPL — obrigação de oferecer o código-fonte do binário distribuído |
| Aviso de licença | obrigatório no pacote (o `LICENSE.GPL` do FFmpeg) |
| Binário no repositório | **não** — `.gitignore` mantém `resources/ffmpeg/ffmpeg` fora do git |
| Binário no pacote | **só** com o gate fechado (o `extraResources` já está pronto) |
| Script | `scripts/prepare-ffmpeg.mjs` — baixa, valida e remove (`--remove`) |

O que **não** depende do parecer jurídico: o app funciona com o FFmpeg do
sistema (`origem: "path"`) e o diagnóstico mostra que faltam filtros. O que
depende: o pacote sair com um binário embutido.

As duas origens foram exercitadas nesta máquina:

```json
"origem": "path"       // /usr/bin/ffmpeg 6.1.1-3ubuntu5
"origem": "empacotado" // ffmpeg 6.0-static (resources/ffmpeg/ffmpeg)
```

#### 8.3.4 A chave de IA no cofre funcionou de ponta a ponta

O cofre (`safeStorage`) tinha uma chave salva; o smoke com esse perfil
executou a **geração real** de roteiro: job enfileirado, barra de progresso
visível, fases reais ("gerando o primeiro bloco", "gerando o encerramento"),
3 cenas com texto, duração, direção visual e 3 referências, dentro da margem
de 10% do tempo pedido.

Duas correções de produto saíram desse teste:

1. **O lock de instância única ficava no diretório errado.**
   `app.setPath('userData', …)` era chamado **depois** de
   `app.requestSingleInstanceLock()`. O lock do Chromium mora no `userData`:
   cada perfil acabava com um lock em `XDG_CONFIG_HOME/@yt/desktop/` (o nome
   do pacote) em vez de `XDG_CONFIG_HOME/YouStudio/`. E um perfil **copiado**
   carregava o lock do perfil de origem — a cópia saía em 0,1 s sem fazer
   nada. A ordem correta é: `userData` → lock → resto do boot.
2. **`pnpm package` quebrava na segunda rodada.** `pnpm deploy` recusa uma
   pasta que não está vazia (`ERR_PNPM_DEPLOY_DIR_NOT_EMPTY`). Agora
   `scripts/deploy-api.mjs` limpa `deploy/api` antes, faz o deploy, regenera
   o Prisma Client **dentro** do pacote e confere o engine.

Um terceiro achado foi um bug de produto, não de infra: **gerar títulos
apagava uma escolha feita durante a geração**. `titles.generate` limpa
`tituloEscolhido` ao final; se a pessoa clicasse em "Usar este título"
enquanto a geração rodava, a escolha era apagada segundos depois. Agora o
backend só limpa o título se ele **não mudou** desde o início da geração
(comparação dentro do próprio `updateMany`), e a tela relê o projeto depois
de gerar.

### 8.4 Descobertas da prova 11 (narração na UI real)

A etapa 4 expôs três problemas de **produto** (não de harness) que só
aparecem quando a voz é gerada de verdade:

| Problema | Sintoma | Correção |
|---|---|---|
| A tela só consultava o **cofre** | com a chave vinda do **ambiente** (CI, servidor), a geração funcionava mas a UI dizia "a voz ainda não está configurada" e desabilitava a amostra | o Main olha as duas origens e informa qual é: `origem: 'cofre' \| 'ambiente'`, no mesmo contrato do resumo mascarado |
| A mensagem de erro mandava configurar um arquivo que não existe | o backend respondia "Defina `FISH_API_KEY` em `apps/api/.env`" — caminho do app web, não do produto | `DESKTOP_MODE=1` faz o backend responder "em Configurações → Voz (Fish Audio)" |
| O smoke concluía cedo demais | o clique apenas agenda o pedido; a fila ainda nascia depois, e "nenhum job na fila" era lido como sucesso | o harness espera o job **aparecer** antes de esperar o fim |

Um detalhe do player saiu junto: com `preload="none"` o Chromium só busca o
áudio quando o usuário dá play, e a duração não aparece — o player parecia
quebrado. Com `preload="metadata"` a mídia é buscada pelo protocolo assim que
a URL entra, e o player mostra o tempo real do WAV.

O caminho do áudio no renderer ficou fechado: o `<audio>` aponta para
`youstudio-media://cache/<hash>.wav`, obtido por `media.fetch` — nunca para a
porta do backend e nunca com token na URL. O protocolo já respondia `206` com
`content-range` (prova 6), então o *seek* de áudio é o mesmo caminho que o de
vídeo usará quando o MP4 montado for servido pelo protocolo (pendente — a
etapa 9 provedora gera o arquivo, mas ainda não o expõe para o `<video>`).

E a regra de versões ficou explícita: usar uma versão antiga de áudio **perde
a aprovação** da cena (o status volta para `gerado`). Quem decide isso é o
backend; o renderer só reflete.

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.5.

### 8.5 Descobertas da prova 12 (imagens na UI real)

A etapa 5 expôs três problemas de **runtime** que só aparecem quando um
arquivo de verdade entra pelo diálogo do sistema:

| Problema | Sintoma | Correção |
|---|---|---|
| O Markdown exportado embute `http://127.0.0.1:<porta>/scenes/<id>/image` | o `.md` salvo não abria fora do app — e a porta muda a cada execução | o Main baixa a imagem atual, salva em `imagens/cena-00N.<ext>` ao lado do documento e reescreve a URL para caminho relativo |
| O Electron não tem `webkitdirectory` | não há como escolher uma pasta de imagens pelo navegador | upload em lote pelo `showOpenDialog` com `openDirectory`; a associação arquivo → cena é pelo **número no nome** (`cena-001.png`), como no app web |
| O `POST /projects/:id/visual` **sempre** enfileirava a geração da imagem | no Desktop o mapa/linha do tempo também é criado fora do app, então a imagem ia ser gerada por IA sem querer | flag `gerar: false` no `CreateVisualAssetInput`: o backend só enfileira quando `gerar !== false`, e o app web (que não manda a flag) continua como era |

Uma decisão de **produto** veio junto: no Desktop a imagem da cena é criada
**fora** do app (Google Flow, Nano Banana, o gerador que o usuário usar) e
**enviada** para a cena. A tela mostra o prompt para copiar, o guia de estilo
com autosave no blur, o export dos dois Markdown e a verificação imagem ×
narração (job com IA de visão). Não existe botão de gerar imagem por IA — e
também não existe mock: a cena sem imagem mostra o espaço reservado.

O tipo do arquivo é lido pela **assinatura** (PNG/JPEG/WebP), não pela
extensão, e o limite de 10 MB é conferido no Main antes de qualquer ida à
API. Cancelar o diálogo **não é erro**: o Main devolve `null` e a tela não
mostra alerta.

O upload em lote tem uma regra que só o app web já tinha: arquivo sem número
reconhecível não derruba o lote — vira **problema** listado na tela, e a cena
que já recebeu imagem não é sobrescrita.

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.6.

### 8.6 Descobertas da prova 13 (tags na UI real)

A etapa 6 expôs um problema de **runtime** que só aparece quando o backend
**substitui** a lista salva:

| Problema | Sintoma | Correção |
|---|---|---|
| Duas escritas (`PUT /projects/:id/tags`) sobrepostas | o backend apaga e regrava as tags; a que commitasse por último venceria e a tag digitada pelo usuário sumia | a tela serializa as gravações em uma fila — uma requisição por vez |
| Resposta antiga sobrescrevendo estado novo | a resposta da primeira gravação voltava depois da segunda e trazia a lista antiga, desfazendo a edição que o usuário já via | cada requisição carrega um número; só a mais recente pode mexer no estado exibido |

O detalhe que vale mais que o conserto: a tela salva de forma **otimista**
(mostra a tag antes da resposta do servidor), e a verificação automatizada
não pode confiar no DOM — ela confere o **banco**, esperando a persistência.
A prova passou a esperar o fato persistido (`esperarTags`), e é por isso que
ela continua digitando as duas tags **sem** esperar a primeira gravação: é
justamente o caso que reprova se a fila não existir.

O limite de 500 caracteres tem duas camadas: o backend recusa e a tela barra
antes de enviar, com mensagem que aponta a regra — e o campo continua com o
texto recusado, para a pessoa poder encurtar (como no app web).

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.7.

### 8.7 Descobertas da prova 14 (thumbnails na UI real)

A etapa 7 é a etapa 5 de novo (a imagem é criada fora do app e **enviada**),
e o mesmo caminho de runtime se aplica: diálogo nativo no Main, leitura e
validação do arquivo no Main, `POST /thumbnails/:id/image/upload` com o
token só no Main, e a miniatura servida pelo protocolo `youstudio-media://`
(`200`, `image/jpeg` — o backend recorta para 1280×720 antes de guardar).

Três coisas apareceram que não existiam nas etapas anteriores:

| Problema | Sintoma | Correção |
|---|---|---|
| A etapa **dependia da IA** para existir | sem chave de texto não havia nem um espaço para enviar a primeira thumbnail — a etapa inteira ficava bloqueada | `POST /projects/:id/thumbnails/manual` cria as quatro variações sem chamar a IA (texto vazio); o botão "Criar 4 variações (sem IA)" usa esse caminho e o app web segue usando `/generate` |
| O prompt pedia um texto vazio | `promptThumbnail` montava `texto grande e legível …: ""` e a IA inventava palavras | sem texto definido, o prompt pede imagem **sem texto** |
| Quase toda escrita devolve a **lista inteira** | upload, texto e escolha respondem com as quatro variações; duas respostas fora de ordem mostravam um estado velho (a miniatura sumia) | as escritas passam por uma fila no renderer: uma requisição por vez, cada resposta aplicada na ordem em que a escrita aconteceu |

O download é o caso novo do contrato: no app web é um `<a download>` com a
URL da API; no Desktop o Main busca o binário (`fetchBinary`) e o
`showSaveDialog` decide onde o arquivo vai. O renderer recebe só o caminho
final — nunca monta link.

Um achado de **outra** etapa apareceu aqui: o gate da etapa 5 exigia
"nenhum job em andamento", e a verificação imagem × narração é um job. Com
o provedor lento (a chamada de visão tem timeout de 180 s, com três
tentativas), a etapa 5 ficava trancada por minutos e **nunca** liberava o
avanço para as etapas 6 e 7. A verificação é um **aviso**, não um gate — é o
que o app web faz e o que o backend exige (`POST /images/approve` só olha
as imagens). O gate voltou a ser "todas as cenas com imagem atual".

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.8.

### 8.8 Descobertas da prova 15 (descrição na UI real)

A etapa 8 é a primeira em que o **conteúdo** da tela (e não um arquivo) é o
produto: um texto longo, colado, salvo no blur. O mesmo caminho de runtime
das outras etapas se aplica (IPC com Zod, `Result<T>`, nada de URL ou token
no renderer), mas três coisas apareceram:

| Problema | Sintoma | Correção |
|---|---|---|
| Os capítulos **dependiam da IA** para existir | no app web eles nascem dentro do `POST /description/generate`, que chama o modelo de **texto**: sem chave, a etapa ficava sem capítulos — e o YouTube só mostra capítulos com 3 ou mais | `POST /projects/:id/description/chapters` cria a lista **sem IA**: os tempos vêm da linha do tempo real (começo de uma cena de verdade) e o título de cada um sai da narração da cena. O botão "Criar capítulos (sem IA)" usa esse caminho; o app web segue usando `/generate` |
| A geração pela IA **reescreve** a lista de capítulos e o texto | duas respostas fora de ordem mostravam um estado velho (o texto digitado sumia, ou os capítulos reapareciam) | as escritas passam por uma fila no renderer: uma requisição por vez, cada resposta aplicada na ordem em que a escrita aconteceu |
| O tempo limite da IA é **outro** | a chamada do modelo de texto pode passar de um minuto; o `request()` do Main não tem timeout próprio (o do backend manda), mas a tela precisa mostrar que está trabalhando | o botão fica em "Gerando..." e a espera do smoke é de 240 s |

Um detalhe de **produto** apareceu na prova: cada capítulo começa no início
de uma cena (é a regra que o YouTube aceita — o tempo precisa existir no
vídeo). Num vídeo com poucas cenas, as âncoras caem na mesma cena e a lista
fica com menos de 3 itens — e o YouTube **não mostra** capítulos com menos de
3. A tela agora avisa isso em vez de mostrar uma lista que parece pronta e
não aparece no YouTube.

> O resto do texto (gancho, resumo, chamada para se inscrever e hashtags) é
> gerado pela IA; escrito à mão, ele é o que a pessoa colar no YouTube. O
> botão "Copiar capítulos" existe porque, no caminho sem IA, é o que falta
> para montar o texto final.

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.9.

### 8.9 Descobertas da prova 16 (vídeo na UI real)

A etapa 9 é a última e a que junta tudo: a prévia, os ajustes (movimento de
câmera, legendas e música), a revisão final, a análise de áudio, a montagem do
MP4 e os dois downloads. O caminho de runtime é o das outras etapas (IPC com
Zod, `Result<T>`, nada de URL ou token no renderer), mas quatro coisas
apareceram:

| Problema | Sintoma | Correção |
|---|---|---|
| A montagem depende de **três** coisas ao mesmo tempo | sem narração, sem imagem e sem FFmpeg, o botão de montar era um mistério: a tela não dizia o que faltava | a tela mostra as duas faces: `GET /projects/:id/export` devolve **quais cenas** estão sem narração ou imagem (`faltando`), e `api.diagnostics()` → `diag.ffmpeg` diz se o FFmpeg está disponível (e de onde veio). O botão só libera com `faltando` vazio; o aviso do FFmpeg aparece no topo, com o motivo exato |
| O download do MP4 e do ZIP **não** pode ser um link | no app web é um `<a download>` com a URL da API; no Desktop isso significaria um `Buffer` de dezenas de MB passando pelo IPC | o Main faz `fetchToFile`: o binário vai **do stream direto para o arquivo no disco**, e o `showSaveDialog` do sistema decide o nome e o lugar. O nome sugerido do MP4 é o **título do projeto** |
| A **pasta** da biblioteca de músicas chegava ao renderer | `MusicResponse.biblioteca.pasta` é um caminho absoluto do computador — no renderer isso é um caminho que não deveria existir | o Main remove o campo antes de responder (`semPastaBiblioteca`) e quem abre a pasta é o Main (`files:openMusicLibrary` → `shell.openPath`) |
| A tela do *download* depende do **polling** | o botão "Baixar MP4" só aparece quando a tela recebe o status de concluído; a prova clicava quando a API já respondia `concluido` e às vezes o botão ainda não existia | a prova espera o **botão** (é o que o usuário espera) e só então clica |

Duas correções de produto apareceram no renderer, e as duas são da mesma
família: **o valor salvo tem que ser o que o usuário mexeu, e a tela tem que
mostrar o estado novo**.

| Sintoma | Correção |
|---|---|
| Os controles de volume (tamanho da legenda e volume da música) salvavam no `onBlur` o valor do *render* anterior: se o `input` e o `blur` chegassem no mesmo instante (arrastar o controle e sair dele de uma vez), o valor gravado era o antigo | os valores ficam em `ref`, atualizadas na hora do `onChange`; o `onBlur` (e o `onPointerUp`) gravam o valor **de verdade** |
| O trilho de etapas continuava mostrando o estado velho do projeto: o avanço acontece no banco, na etapa anterior, e o layout carregava o projeto **uma vez** | o layout recarrega o projeto em segundo plano ao trocar de rota — sem desmontar a etapa, então o que está sendo escrito não some da tela |

Um detalhe de **produto** que a prova deixou explícito: a prévia da etapa 9 é
a **simulação** do vídeo final (as imagens da cena com o movimento de câmera e
as legendas queimadas, desenhadas no renderer). O *seek* no MP4 montado
continua dependente de servir o arquivo final pelo protocolo `youstudio-media://`
— é a lacuna que já estava anotada no `06` (§12).

Detalhamento e evidência em `05-SPIKE-RESULTS.md` §5.10.
