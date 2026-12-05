# 05 — Resultados do spike de runtime

> Executado em 27/11/2026 contra o repositório `youstudio-desktop` criado a partir de `teste-youstudio-creator`.
> Escopo: **provas 1–7, 8, 9, 10, 11, 12, 13, 14, 15 e 16** do `04-BUILD-RUNTIME.md`. A prova 8 (FFmpeg + fontes) foi executada numa segunda rodada, depois da instalação do FFmpeg e da preparação das fontes empacotadas (§5.4). A prova 11 (etapa 4 — Narração) foi executada numa terceira rodada, com a voz do Fish Audio configurada (§5.5). A prova 12 (etapa 5 — Imagens) foi executada numa quarta rodada: as imagens são criadas **fora** do app e enviadas, então ela **não depende de IA** (§5.6). A prova 13 (etapa 6 — Tags) é a quinta rodada de interface: tem caminho sem IA (digitar e salvar) e caminho com IA (§5.7). A prova 14 (etapa 7 — Thumbnails) é a sexta: a imagem também é criada **fora** do app e enviada, e a etapa **não depende de IA** — as quatro variações podem ser criadas à mão (§5.8). A prova 15 (etapa 8 — Descrição) é a sétima: o texto é escrito à mão e os capítulos nascem da linha do tempo real, então a etapa também **não depende de IA** (§5.9). A prova 16 (etapa 9 — Vídeo final) é a oitava: é a etapa que **monta o MP4**, então ela depende do FFmpeg (D6) e da narração — e é por isso que a prova tem duas rotas: com narração, o MP4 real é montado e baixado; sem narração, o caminho honesto (a tela avisa o que falta e o botão fica travado) é o provado (§5.10).

## 1. Ambiente

| Item | Valor |
|---|---|
| SO | Linux (kernel 7.0.0-44-generic) |
| Electron | 33.4.11 (Node 20.18, Chromium 130) |
| Node do host | 26.13.1 |
| pnpm | 9.12.0, `node-linker=hoisted` |
| Prisma | 6.19.3 |
| Backend | NestJS 10 em `utilityProcess` |
| Renderer | React 19 + Vite 5 + React Router 7 + Tailwind 3 |
| FFmpeg | `/usr/bin/ffmpeg` 6.1.1-3ubuntu5 (sistema, GPL) + estático 6.0 empacotado (§5.4) |
| Fontes | Noto Sans empacotada (OFL), 4 arquivos; `fonts.conf` gerado no boot |

## 2. Resultado

| # | Prova | Status | Evidência |
|---|---|---|---|
| 1 | `electron-vite` + `electron-builder` geram build instalável | ✅ | `release/linux-unpacked/youstudio`, 728 MB |
| 2 | Prisma abre SQLite em `userData` no build empacotado | ✅ | banco criado em `$XDG_CONFIG_HOME/YouStudio/database/youstudio.sqlite` |
| 3 | `pnpm deploy` + `extraResources` funcionam em instalação limpa | ✅ | smoke rodou a partir de `resources/api`, sem `node_modules` do repo |
| 4 | `utilityProcess` sobe o Nest com porta dinâmica e token | ✅ | `semTokenStatus: 401`, `comTokenStatus: 200`, `portaDinamica: true` |
| 5 | `migrate deploy` no primeiro boot | ✅ | 11 migrações aplicadas, 15 tabelas, `_prisma_migrations` preenchida |
| 6 | `youstudio-media://` com Range e bloqueio de traversal | ✅ | `206`, `content-range: bytes 10-19/4096`, traversal `403` |
| 7 | `safeStorage` criptografa e decifra | ✅ | backend `gnome_libsecret`, `secretRoundtrip: true` |
| 8 | FFmpeg + fontes no build empacotado | ✅ | 3 s em H.264/AAC com a **fonte empacotada**, nas duas origens (`path` e `empacotado`) — §5.4.1 |
| 9 | Fatia vertical Definições + Títulos na UI real | ✅ | projeto criado pelo botão, autosave, etapa avançada e título persistido |
| 10 | Etapa 3 (roteiro) na UI real | ✅ | roteiro importado, autosave no blur conferido no SQLite, gate de avanço, job de IA executado (falha sem chave, **geração real** com chave — §5.4.2) |
| 11 | Etapa 4 (narração) na UI real | ✅ | geração real pelo Fish Audio, áudio servido pelo protocolo `youstudio-media://`, versões, aprovação e avanço de etapa — §5.5 |
| 12 | Etapa 5 (imagens e storyboard) na UI real | ✅ | PNG real enviado pelo diálogo nativo, miniatura servida pelo protocolo `youstudio-media://`, export com URLs reescritas, job de verificação (falha honesta sem provedor), mapa/linha do tempo e avanço de etapa — §5.6 |
| 13 | Etapa 6 (tags) na UI real | ✅ | tags digitadas e persistidas na ordem, contador de caracteres conferido, limite de 500 caracteres recusado antes do banco, geração por IA (falha honesta sem provedor, **22 tags reais** com chave) e avanço de etapa — §5.7 |
| 14 | Etapa 7 (thumbnails e testes A/B de CTR) na UI real | ✅ | quatro variações criadas **sem IA**, texto digitado salvo no blur e conferido no banco, imagem enviada pelo diálogo nativo e servida pelo protocolo `youstudio-media://` (`200`, `image/jpeg`), escolha no banco, download no disco, export dos prompts em Markdown e avanço de etapa — §5.8 |
| 15 | Etapa 8 (descrição, capítulos e SEO) na UI real | ✅ | capítulos **sem IA** (tempos da linha do tempo real e títulos da narração da cena), texto digitado salvo no blur e conferido no banco, geração pela IA (falha honesta sem provedor, descrição real com chave) e avanço para `video` — §5.9 |

Extras verificados no mesmo smoke:

| Item | Resultado |
|---|---|
| Renderer sem Node (`require`/`process`/`module`) | `undefined/undefined/undefined` |
| Bridge do preload exposto | `typeof window.youstudio === 'object'` |
| App React montado no build empacotado | `appMontado: { filhos: 3, titulo: "Seus vídeos" }` |
| IPC real (renderer → Main → Nest → SQLite) | `apiReady: true` |
| CSP de produção sem `unsafe-eval` | `evalCsp: "bloqueado"` |
| Protocolo de mídia, requisição completa | `200` com `accept-ranges: bytes` |
| Protocolo de mídia, requisição parcial | `206`, `content-range: bytes 10-19/4096`, 10 bytes |
| Protocolo de mídia, tentativa de traversal | `403` (nenhum arquivo fora da raiz) |
| Persistência após reiniciar o app | `projectsBefore: 1` na segunda execução |
| Processo órfão do backend após sair | nenhum |

Saída literal (instalação limpa):

```json
{
  "migrationsOk": true,
  "dbFile": "/tmp/opencode/ys-fresh2/YouStudio/database/youstudio.sqlite",
  "dbExists": true,
  "projectsBefore": 0,
  "projectsAfter": 1,
  "persisted": true,
  "semTokenStatus": 401,
  "comTokenStatus": 200,
  "portaDinamica": true,
  "safeStorage": { "available": true, "backend": "gnome_libsecret", "seguro": true },
  "secretRoundtrip": true,
  "renderer": {
    "bridgeType": "object",
    "nodeGlobals": "undefined/undefined/undefined",
    "apiReady": true,
    "secretsSeguro": true,
    "evalCsp": "bloqueado",
    "media": {
      "completoStatus": 200,
      "acceptRanges": "bytes",
      "parcialStatus": 206,
      "contentRange": "bytes 10-19/4096",
      "parcialBytes": 10,
      "travessiaStatus": 403
    }
  }
}
```

> A prova 6 validou o **protocolo**. O *seek* dentro de um `<audio>` real foi exercitado na prova 11 (§5.5, o WAV do Fish Audio servido pelo mesmo protocolo); o *seek* dentro de um `<video>` ainda não foi, porque isso exige servir o MP4 montado pelo protocolo — a etapa 9 (§5.10) gera o arquivo e o baixa para o disco, mas ainda não o expõe para o `<video>`.

## 3. Descobertas que a documentação não previa

### 3.1 `pnpm deploy` gera o Prisma Client no lugar errado
O `postinstall` do pacote roda no diretório de **origem** (`apps/api`), então o client cai no `node_modules` da raiz e **não entra** em `deploy/api`. O app empacotado abriria sem o client.

**Correção aplicada:** `scripts/deploy-api.mjs` regenera com `cwd = deploy/api` e valida que `deploy/api/node_modules/.prisma/client` existe. Sem esse passo, a prova 3 falha de forma silenciosa — o erro só aparece em runtime, no instalado.

### 3.2 `electron-builder` não infere a versão do Electron com `hoisted`
Com o binário hoisted para a raiz, o builder não acha `electron` a partir de `apps/desktop` e aborta. **Correção:** `electronVersion` fixo no `electron-builder.yml` e versão exata (sem `^`) no `package.json`.

### 3.3 O executável herdou o nome do pacote
Sem `executableName`, o binário saiu como `@ytdesktop`. **Correção:** `executableName: youstudio`.

### 3.4 O backend em `utilityProcess` não loga a porta
Confirmado na prática: o handshake por `parentPort.postMessage({ type: 'ready', port })` é necessário. Parsing de stdout teria funcionado por acaso e quebraria com `NODE_ENV=production`/logs JSON.

### 3.5 `safeStorage` no Linux depende do keyring
Nesta máquina retornou `gnome_libsecret` e funcionou. Em ambiente sem keyring o backend vira `basic_text`; por isso `secrets.ts` trata `basic_text` como **inseguro** e recusa gravar, em vez de cair silenciosamente em texto puro.

## 4. Orçamento de tamanho (problema real)

| Artefato | Tamanho |
|---|---|
| `deploy/api` | 430 MB |
| `release/linux-unpacked` | 728 MB |

Maiores contribuintes:

| Pacote | Tamanho | Observação |
|---|---|---|
| `@prisma` (client + engines) | 114 MB | 4 engines de ~17–21 MB cada |
| `prisma` (CLI) | 107 MB | necessário para `migrate deploy` em runtime |
| `effect` | 34 MB | dependência transitiva do CLI |
| `typescript` | 23 MB | deveria ser dev-only; investigar |
| `swagger-ui-dist` | 11 MB | inútil no Desktop (Swagger é desligado) |

**Backlog de redução:** empacotar só o engine da plataforma alvo (−60 MB por build), remover `swagger-ui-dist`/`@nestjs/swagger` do caminho de runtime, e avaliar `prisma migrate deploy` via engine mínimo em vez do CLI completo.

## 5. O que continua não provado

| Item | Bloqueio |
|---|---|
| Seek dentro de um `<video>` real | o *seek* de **áudio** foi provado (§5.5, protocolo com Range); o de vídeo ainda depende de servir o MP4 final pelo protocolo — a prévia da etapa 9 é a simulação com Ken Burns e legendas (§5.10) |
| **Distribuição do FFmpeg empacotado** | gate jurídico GPL **aberto**: o binário está pronto (`scripts/prepare-ffmpeg.mjs`), mas empacotá-lo no produto exige parecer, aviso de licença e oferta do código-fonte (§5.4.1) |
| Windows / macOS | só Linux foi testado; nenhuma afirmação sobre os outros SOs |
| Instalador (NSIS/DMG/AppImage) | o spike usou `--dir`, não instalador |
| Upgrade/downgrade de schema | só o primeiro boot foi exercitado |
| Importação de projeto (ZIP) | `files.pick` + token de upload ainda não implementados |

## 5.1 Segunda rodada: protocolo de mídia e envelope de erro

Depois da primeira rodada, o protocolo `youstudio-media://` e o envelope `Result<T>` foram implementados:

- `apps/desktop/src/main/media-protocol.ts` — esquema privilegiado, `protocol.handle` com `200`/`206`/`416`/`403`.
- `apps/desktop/src/main/media-cache.ts` — busca o binário na API, grava em `temp/media-cache` e devolve `mediaUrl`.
- `apps/desktop/src/main/result.ts` — envelope, códigos de erro e mapeamento HTTP → `AppErrorCode`.
- `apps/desktop/src/main/ipc.ts` — handlers passam a devolver `Result<T>` e traduzem falha em `AppError`.
- CSP de produção e de dev ganharam `youstudio-media:` em `img-src`, `media-src` e `connect-src` — sem isso o `fetch` e o `<audio>` do renderer são bloqueados pela própria política.

Isso validou que o contrato do `06-IPC-CONTRACT.md` é executável, e não apenas plausível.

## 5.2 Terceira rodada: prova 9 — fatia vertical Definições + Títulos

A interface do app web foi portada para o renderer do Electron (React 19 + Vite + React Router 7 + Tailwind, com o tema "Studio Red Stream" intacto). O teste **dirige a UI real** — clica nos botões e digita nos campos — e confere o resultado no SQLite:

```json
"fatiaVertical": {
  "novoVideoNavegou": true,
  "camposPreenchidos": true,
  "autosaveConcluido": true,
  "camposNoDom": {
    "ideia": "Economia domesticada em 2026",
    "tema": "Um painel sobre como a inflacao afeta o orcamento da casa.",
    "estado": "Salvo automaticamente"
  },
  "temaPersistido": "Um painel sobre como a inflacao afeta o orcamento da casa.",
  "ideiaPersistida": "Economia domesticada em 2026",
  "botaoAvancar": "clicado",
  "avancouParaTitulos": true,
  "cartaoDaIdeiaVisivel": true,
  "tituloAdotado": true,
  "tituloPersistido": "Economia domesticada em 2026",
  "etapaAtual": "titulos",
  "configuracoesCarregaram": true
}
```

Coberto por essa prova:

| Passo | Como é verificado |
|---|---|
| Criar projeto | clique em "Novo vídeo" → a URL vai para `#/projetos/<id>/definicoes` |
| Digitar | setter nativo + evento `input` (é assim que o React ouve) |
| Autosave | o indicador vira "Salvo automaticamente" **e** o valor é lido de volta do banco |
| Avançar etapa | clique em "Salvar e gerar títulos" → `etapaAtual` = `titulos` no banco |
| Adotar título | clique em "Usar este título" → o botão vira "Escolhido" e `tituloEscolhido` é gravado |
| Configurações | a tela carrega a fila de fallback pelo mesmo contrato |

O caminho "Usar este título" foi escolhido de propósito: **não depende de nenhuma chave de IA**, então a prova roda em máquina sem provedor configurado. A geração por IA continua falhando com honestidade na tela (a captura em `evidencias/03-titulos.png` mostra a mensagem real).

### 5.2.1 Quatro bugs que só a execução da UI revelou

**1. `window-all-closed` encerrava o app no meio da verificação.**
A primeira janela de teste do renderer era destruída ao final do check; o Electron emitia `window-all-closed` e o app Quitava — derrubando o backend e a próxima verificação. Agora o modo `--smoke` ignora esse evento.

**2. Uma segunda instância continuava o boot depois de `app.quit()`.**
`app.requestSingleInstanceLock()` devolvendo `false` chamava `app.quit()`, mas a execução seguia: o processo criava janela, registrava handlers IPC e morria no meio — a UI exibia *"No handler registered for 'projects:list'"*. Agora usa `app.exit(0)`, que interrompe na hora.

**3. `history.replaceState` apagava a rota do `HashRouter`.**
O `TitulosView` usava `window.history.replaceState(null, '', window.location.pathname)` para limpar o `?gerar=1`. Em `file://` o `pathname` é o **caminho do arquivo**, não o da rota: o hash sumia e a navegação quebrava. Substituído por `navigate({ pathname, search: '' }, { replace: true })`, que usa a rota do roteador.

**4. O autosave desmontava o formulário a cada salvamento.**
O layout marcava `carregando` ao recarregar o projeto e trocava o `<Outlet/>` por um esqueleto: a etapa 1 desmontava e remontava 600 ms depois de cada tecla, e o texto que o usuário estava digitando sumia da tela. Agora o recarregamento não desmonta as etapas, e a função de recarga tem identidade estável — sem isso o `useEffect` do autosave entrava em laço (nova identidade a cada render → novo `setTimeout` → novo salvamento → novo render).

## 5.3 Quarta rodada: prova 10 — etapa 3 (roteiro) na UI real

A etapa 3 foi portada do `apps/web` para o renderer Electron com o mesmo
comportamento do original: edição de cena com autosave **no blur**, reordenação,
adição/remoção, revisão editorial com aceitar/rejeitar, importação e exportação
em Markdown, e o gate que só libera "Aprovar e continuar" quando há pelo menos
uma cena **e** a revisão editorial não tem pendentes.

### 5.3.1 O que a prova exercita

O roteiro entra por um caminho **sem IA**: um Markdown colado na própria tela.
É o mesmo formato do arquivo exportado (`## Cena N`, `**Texto narrado**`,
`**Descrição visual**`) e o backend importa de verdade — não há mock em lugar
nenhum.

Trecho do `SMOKE_RESULT` do build empacotado:

```json
"roteiroImportado": true,
"cenaEditadaNoBanco": true,
"duracaoEditadaNoBanco": true,
"totalSegundos": 42,
"roteiroManual": true,
"estadoDaCena1": {
  "texto": "Inflacao e orcamento: o primeiro bloco explica o problema, revisado a mao.",
  "duracao": "22",
  "erro": null
},
"continueLiberado": true,
"avancouParaNarracao": true,
"etapaAtualFinal": "narracao",
"iaConfigurada": false,
"voltouAoRoteiroParaGerar": true,
"erroDaGeracaoVisivel": true,
"erroDaGeracao": "Não foi possível concluirO modelo GEMINI_MODEL_TEXT não está configurado. Abra Configurações e informe o nome do modelo."
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 3 | clique em "Aprovar e continuar" na etapa 2 → aparece `roteiro-pagina` |
| Importar roteiro | Markdown colado + "Importar colado" → `cena-1` e `cena-2` no DOM |
| Autosave no blur | edita o texto e a duração, sai do campo → `PATCH` chega ao SQLite (`cenaEditadaNoBanco`, `duracaoEditadaNoBanco`) |
| Roteiro manual | `roteiroManual: true` → a revisão editorial deixa de ser obrigatória |
| Gate de avanço | "Aprovar e continuar" habilitado (`continueLiberado`) → `etapaAtual` = `narracao` |
| Job de IA sem chave | clica em "Gerar roteiro" → o job roda e a falha aparece na tela, sem fingir sucesso |

A última linha é a mais importante: **a geração por IA é exercitada de verdade
mesmo sem provedor**. O job entra na fila, o worker roda, a chamada ao modelo
falha e o erro chega na tela traduzido. Um mock teria "gerado" um roteiro
falso — o smoke registraria sucesso onde o usuário veria uma falha.

### 5.3.2 A geração virou job (mudança de contrato)

No app web, `POST /projects/:id/script/generate` era **síncrono**: a requisição
ficava aberta por minutos enquanto o modelo escrevia o roteiro inteiro. Isso
não serve no Desktop, onde a tela precisa responder e o usuário precisa poder
continuar usando o app.

No Desktop o endpoint enfileira e responde na hora:

| Antes (web) | Agora (Desktop) |
|---|---|
| `POST /script/generate` segura a conexão | `POST /script/generate` devolve `{ job }` imediatamente |
| Sem progresso | `Job.progresso` (0–100) + `Job.fase` (texto) na fila |
| Travava a tela | a tela acompanha por polling de `jobs.list` a cada 1,5 s |
| 1 bloco só | continua em blocos até 90% do tempo pedido |

O progresso é reportado em 8% (primeiro bloco), até 80% (blocos de
desenvolvimento, proporcional ao tempo já escrito), 85% (fechamento) e 93%
(revisão), fechando em 100%. A migration `20261127120000_job_progresso`
adiciona as colunas `progresso` e `fase` à tabela `Job`.

O polling é uma limitação conhecida, registrada em `06-IPC-CONTRACT.md` §12:
o evento push `jobs:changed` continua pendente.

### 5.3.3 Três bugs que só a execução da UI revelou

**1. O `blur` não dispara em janela oculta.**
O autosave do roteiro depende de `onBlur`. No smoke, a janela é criada com
`show: false`: o Chromium troca o `document.activeElement`, mas **não** emite
`blur`/`focusout` — eventos de foco só são disparados em janela focada. O
código da aplicação estava certo; o harness é que não produzia o evento. A
correção foi no smoke: o `focusout` nativo é emitido explicitamente, que é
exatamente o que o React transformaria em `onBlur` quando o usuário real
clica em outro campo. Em uso normal (janela visível e focada), o caminho
original funciona sem nenhum código especial.

**2. O `capturePage()` devolvia o quadro anterior.**
A janela oculta não produz quadros novos, então a captura de tela saía com o
estado velho do DOM — a evidência mostrava a tela anterior à edição. Agora, com
`YOUSTUDIO_SMOKE_SHOTS=1`, a janela é tornada visível com `showInactive()` (sem
roubar o foco) antes da captura, e há uma pausa curta para o quadro ser pintado.

**3. `window.confirm` não pertence a um app Desktop.**
Apagar uma cena, substituir o roteiro inteiro ou pular a revisão editorial
são decisões destrutivas: o app web usava `window.confirm`, que no Electron
vira um diálogo do navegador (estilo e comportamento inconsistentes entre
SO's). Agora quem pergunta é o Main, com `dialog.showMessageBox` nativo: o
renderer pede a confirmação pelo canal `files:confirm` e o **Main** decide.

### 5.3.4 A revisão editorial ficou na tela, com os mesmos portões

O painel de revisão foi portado com as regras do original: a IA aponta problemas
factuais, cada apontamento é **aceito** ou **rejeitado** pelo usuário, e aceitar
uma sugestão troca o texto da cena e desatualiza narração e imagem — mas só
se o trecho original ainda existir no texto atual (senão a tela avisa e a
correção fica com o usuário).

O gate de avanço é o mesmo do app web: com pelo menos uma cena e revisão
pendente, o botão fica bloqueado e aparece o caminho explícito "Continuar sem
concluir a revisão". Roteiro importado (`roteiroManual = true`) dispensa a
revisão.

## 5.4 Quinta rodada: prova 8 — FFmpeg, fontes e a geração real pela IA

Com o FFmpeg instalado na máquina e uma chave de IA salva no cofre, os dois
bloqueios que faltavam foram fechados: **prova 8** (FFmpeg + fontes) e a
**geração de roteiro pela IA de verdade**.

### 5.4.1 Prova 8: FFmpeg e fontes no build empacotado

O FFmpeg deixou de ser um binário "assumido no PATH". O backend agora tem um
**localizador** (D6) com três origens, na ordem:

1. `YOUSTUDIO_FFMPEG_PATH` — caminho escolhido pelo usuário;
2. `<resources>/ffmpeg/ffmpeg[.exe]` — binário empacotado;
3. `ffmpeg` do `PATH` — instalação do usuário.

A validação é real: o binário precisa responder `-version` **e** ter os
filtros (`zoompan`, `crop`, `rotate`, `silencedetect`, `loudnorm`, `ass`,
`subtitles`, `drawtext`, `scale`) e os encoders (`libx264`, `aac`) que o
pipeline usa. Um FFmpeg incompleto é rejeitado no boot, com o motivo exato —
não no meio da renderização, com o usuário esperando um vídeo.

Trecho do `SMOKE_RESULT` com o binário empacotado:

```json
"ffmpeg": {
  "origem": "empacotado",
  "versao": "ffmpeg version 6.0-static …",
  "disponivel": true,
  "fontesEmpacotadas": 4,
  "fontsConf": "/…/YouStudio/config/fonts/fonts.conf",
  "fonteUsada": "/…/release/linux-unpacked/resources/fonts/NotoSans-Regular.ttf",
  "fonteEmpacotadaEmUso": true,
  "libassUsouFontconfig": true,
  "videoGerado": true,
  "bytes": 39747,
  "duracaoSegundos": 3,
  "codecVideo": "h264",
  "codecAudio": "aac",
  "resolucao": "1280x720"
}
```

O que a prova demonstra, item por item:

| Item | Verificação |
|---|---|
| Binário utilizável | `origem` + `versao` + `disponivel: true` |
| **A fonte é a empacotada** | o log do `drawtext` registra o arquivo usado: `resources/fonts/NotoSans-Regular.ttf` (`fonteEmpacotadaEmUso`) |
| O libass respeita o `fonts.conf` | `libassUsouFontconfig: true` |
| O vídeo final sai certo | 3 s, 1280×720, `h264` + `aac` (`evidencias/12-prova8-legenda-noto-sans.png`) |

A fonte não é conferida por inspeção: o `drawtext` em `-loglevel verbose`
imprime o **caminho exato** do arquivo de fonte que ele usou. Sem o
`fonts.conf`, ele usaria a fonte do sistema — que é exatamente o bug que D7
existe para evitar (o `libass` não falha quando não acha a família: ele cai na
fonte default em silêncio).

O `fonts.conf` é **gerado no boot** pelo Main, em
`userData/config/fonts/fonts.conf`, com o caminho absoluto da pasta de fontes.
Um arquivo estático com o caminho embutido quebraria em toda reinstalação. O
config lista **uma** pasta de fontes (a empacotada, Noto Sans — OFL) e tem
duas regras `<match>` que fazem qualquer família pedida resolver para a Noto:
mesmo uma família inexistente cai na fonte certa, não na do sistema.

**Gate jurídico:** o binário do FFmpeg é **GPL** (o `libx264` é GPL). Ele não
entra no pacote por padrão; `scripts/prepare-ffmpeg.mjs` o baixa e o valida
sob demanda, e o `.gitignore` mantém o binário fora do repositório. As duas
origens foram exercitadas nesta máquina: `origem: "path"` (FFmpeg do sistema)
e `origem: "empacotado"` (binário estático no pacote). O parecer jurídico
continua **aberto** — a parte técnica está pronta, a decisão não é do código.

### 5.4.2 A geração de roteiro pela IA, de verdade

O mesmo smoke, com uma chave no cofre (`safeStorage`), exercita a geração real:

```json
"iaConfigurada": true,
"progressoVisivel": true,
"jobObservado": { "status": "executando", "erro": null, "progresso": 85 },
"jobSumiuDaFila": true,
"fasesDoJob": ["gerando o primeiro bloco", "gerando o encerramento"],
"cenasGeradas": 3,
"roteiroGeradoPelaIA": true,
"dentroDaMargem": true,
"fontesDoRoteiro": 3,
"cenasNaTela": true
```

O que isso prova:

- o botão "Gerar roteiro" enfileira o job e a **barra de progresso aparece**
  (`evidencias/10-roteiro-progresso-ia.png`);
- as fases reais do job são observadas ("gerando o primeiro bloco",
  "gerando o encerramento");
- o modelo escreve o roteiro: 3 cenas com texto em português, duração e
  direção visual, dentro da margem de 10%, com 3 referências
  (`evidencias/11-roteiro-gerado-pela-ia.png`);
- o `roteiroManual` passa a `false` — a geração **substituiu** o roteiro
  importado, e o gate editorial volta a valer;
- o job sai da fila sem erro (`jobSumiuDaFila`), que é como o contrato
  representa a conclusão.

O smoke **não** fica sem prova quando não há chave: o mesmo caminho roda o job
e a tela mostra o erro traduzido ("O modelo GEMINI_MODEL_TEXT não está
configurado"). Os dois caminhos são exercitados.

Para limitar custo, o smoke encurta o projeto para 1 minuto antes de gerar. O
gerador continua em blocos até 90% do tempo pedido — com 1 minuto, uma chamada
resolve.

### 5.4.3 Quatro bugs que esta rodada revelou

**1. O lock de instância única ficava no diretório errado.**
`app.setPath('userData', …)` era chamado **depois** de
`app.requestSingleInstanceLock()`. O lock do Chromium mora no `userData`, então
cada perfil acabava com um lock em `XDG_CONFIG_HOME/@yt/desktop/` (o nome do
pacote) em vez de `XDG_CONFIG_HOME/YouStudio/`. Consequência prática: um perfil
copiado carregava o lock do perfil de origem, e a cópia saía em 0,1 s sem
fazer nada. Agora o `userData` é resolvido antes do lock.

**2. O `pnpm package` quebrava na segunda rodada.**
`pnpm deploy` recusa uma pasta que não está vazia
(`ERR_PNPM_DEPLOY_DIR_NOT_EMPTY`). O `deploy:api` agora limpa `deploy/api`
antes, tudo em `scripts/deploy-api.mjs` — inclusive a regeneração do Prisma
Client dentro do pacote e a conferência do engine.

**3. Gerar títulos apagava uma escolha feita durante a geração.**
`titles.generate` apaga as alternativas antigas **e** limpa
`tituloEscolhido`. Se a pessoa clicasse em "Usar este título" enquanto a
geração rodava, a escolha era apagada segundos depois — e o botão "Gerar
roteiro" ficaria desabilitado sem explicação. Agora o backend só limpa o
título se ele **não mudou** desde o início da geração (comparação no próprio
`updateMany`), e a tela relê o projeto depois de gerar.

**4. O parser das listas do FFmpeg não existia.**
Filtros e encoders são impressos em formatos diferentes (3 flags contra 6), e a
primeira versão do parser aceitava só um deles: o FFmpeg era considerado
"incompleto" e rejeitado. O regexho agora é o mesmo para as duas listas, e o
nome do item precisa começar com letra minúscula — o que descarta as linhas
de legenda (`... = Copy`).

## 5.5 Sexta rodada: prova 11 — etapa 4 (narração) na UI real

A etapa 4 foi portada do `apps/web` para o renderer Electron com o comportamento
do original: amostra de voz, geração por cena ou em lote (fila), player por cena,
versões guardadas para comparação, aprovação por cena e gate de avanço.

### 5.5.1 O que a prova exercita

O roteiro entra por um caminho **sem IA de texto** (Markdown colado na etapa 3) e
a narração é gerada de verdade pelo **Fish Audio** — o único provedor de voz do
produto. Trecho do `SMOKE_RESULT` do build empacotado:

```json
"vozConfigurada": true,
"paginaCarregou": true,
"cenasNaTela": true,
"botaoGerar": "clicado",
"jobsVistos": true,
"cenasNarradas": 2,
"totalDeCenas": 2,
"statusDasCenas": ["1:gerado", "2:gerado"],
"mediaUrl": "youstudio-media://cache/6bfaa49d42a90ceda3f0d22cfe52d602.wav",
"protocolo": { "status": 200, "tipo": "audio/wav", "bytes": 284038 },
"versoesVisiveis": true,
"versaoEmUsoMarcada": true,
"cenaAprovada": true,
"avancouParaImagens": true,
"etapaAtualAposNarracao": "imagens"
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 4 | "Aprovar e continuar" na etapa 3 → aparece `narracao-pagina` com as cenas reais do banco (`evidencias/13-narracao-cenas.png`) |
| Gerar em lote | clique em "Gerar todas as narrações" → a fila cria um job `narracao` por cena (`jobsVistos`) |
| Áudio real | `statusDasCenas` vira `gerado` e o arquivo WAV existe no storage (284 KB para 2 cenas) |
| Player local | o `<audio>` aponta para `youstudio-media://cache/<hash>.wav` — nunca para a porta do backend (`evidencias/14-narracao-gerada.png`) |
| Protocolo com Range | o renderer busca a URL: `200`, `audio/wav`, 284 038 bytes |
| Versões | o painel abre e a versão em uso vem marcada ("Em uso") (`evidencias/15-narracao-versoes.png`) |
| Aprovação | o status da cena vira `aprovado` e o botão "Aprovar e continuar" libera |
| Avanço | `POST /projects/:id/advance` → `etapaAtual` = `imagens` (a etapa 5, portada depois — prova 12) |

O caminho **sem chave** continua sendo exercitado, e ele é o mais honesto de
todos: o job entra na fila, o worker roda, o provedor recusa e a tela mostra a
causa exata — sem nenhum áudio de mentira:

```json
"vozConfigurada": false,
"erroVisivel": true,
"erroDaNarracao": "Uma geração de narração falhouConfigure a chave e o ID da voz do Fish Audio em Configurações → Voz (Fish Audio).Tentar de novo"
```

### 5.5.2 O áudio local muda a forma de servir mídia

No app web, o `<audio>` apontava para `http://localhost:3001/scenes/<id>/audio`
com o token da API na URL. Isso não existe no Desktop: o renderer não conhece a
porta nem o token.

O caminho adotado é o mesmo que já estava provado para imagem e vídeo:

```
renderer → window.youstudio.media.fetch({ kind: 'scene-audio', sceneId })
        → Main → API (com token, só no processo do Main)
        → Main grava em temp/media-cache/<sha256>.wav
        → devolve { mediaUrl: 'youstudio-media://cache/<sha256>.wav' }
        → <audio src="youstudio-media://cache/<sha256>.wav">
```

O arquivo é buscado **uma vez** e fica no cache; o `<audio>` faz o *seek* por
Range contra o protocolo, que já respondia `206` com `content-range` (prova 6).
Por isso a mesma prova serve para `<audio>` e, mais tarde, para `<video>`.

### 5.5.3 Onde a chave da voz mora

O Fish Audio precisa de `FISH_API_KEY` e `FISH_VOICE_ID`. No Desktop, o caminho é
o mesmo das chaves de texto: **cofre do sistema** (`safeStorage`), configurado em
**Configurações → Voz (Fish Audio)** e injetado no backend por variável de
ambiente no arranque. A chave nunca passa pelo renderer nem pelo SQLite.

A tela da etapa 4 avisa antes de tentar: sem a chave e o ID da voz, aparece um
aviso com o caminho para Configurações, e o botão "Ouvir amostra" fica
desabilitado — o app não finge que tem voz. O card de configuração está em
`evidencias/04b-configuracoes-voz.png`.

### 5.5.4 Dois bugs que esta rodada revelou

**1. A chave vinda do ambiente não aparecia na tela.**
O Main só olhava o **cofre** para dizer se a voz estava configurada. Com a chave
injetada por variável de ambiente (é assim que o CI e a instalação em servidor
funcionam), a geração funcionava mas a tela dizia "a voz ainda não está
configurada" e desabilitava a amostra. Agora o Main considera as duas origens e
informa de onde veio a chave ("do ambiente" ou "no cofre do sistema").

**2. A mensagem de erro mandava o usuário procurar um arquivo que não existe.**
O backend é compartilhado com o app web e respondia "Defina FISH_API_KEY e
FISH_VOICE_ID em `apps/api/.env`". No Desktop não existe `.env`: a chave está no
cofre. O backend agora olha `DESKTOP_MODE` e responde "Configure a chave e o ID
da voz do Fish Audio em Configurações → Voz (Fish Audio)" — que é o caminho
real no produto.

## 5.6 Sétima rodada: prova 12 — etapa 5 (imagens e storyboard) na UI real

A etapa 5 foi portada do `apps/web` para o renderer Electron com uma
**decisão de produto** própria do Desktop: **a imagem é criada fora do app**
(Google Flow, Nano Banana, o gerador que o usuário usar) e depois **enviada**
para a cena. Não existe botão de gerar imagem por IA na tela — e também não
existe mock: a cena sem imagem mostra o espaço reservado e o app não finge
que o quadro está pronto.

### 5.6.1 O que a prova exercita

O roteiro entra por um caminho **sem IA de texto** (Markdown colado na etapa 3),
a narração é gerada de verdade pelo Fish Audio e a imagem é enviada como um
**PNG real**, gerado localmente pelo próprio smoke (sem depender da rede).
Trecho do `SMOKE_RESULT` do build empacotado:

```json
"totalDeCenas": 2,
"promptsProntos": true,
"estiloNaTela": true,
"imagemEnviada_1": true,
"imagemEnviada_2": true,
"statusDasCenas": ["1:gerado", "2:gerado"],
"versaoMidia": [2, 2],
"todasComImagem": true,
"mediaUrl": "youstudio-media://cache/30ea6dd0da6bde5e0a2593705fc166aa.png",
"protocolo": { "status": 200, "tipo": "image/png", "bytes": 4357 },
"exportou": true,
"exportTemCena": true,
"exportTemPrompt": true,
"exportUrlLocal": true,
"exportImagensAoLado": true,
"verificacaoJobVisto": true,
"verificacaoErroNaTela": true,
"modalElementoAberto": true,
"elementoVisualCriado": true,
"imagemElementoEnviada": true,
"continueLiberado": true,
"avancouParaTags": true,
"etapaAtualAposImagens": "tags"
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 5 | "Aprovar e continuar" na etapa 4 → aparece `imagens-pagina` com as cenas reais do banco (`evidencias/16-imagens-cenas.png`) |
| Prompt e estilo | `promptsProntos` (todo prompt tem texto) e `estiloNaTela` (o guia de estilo, com autosave no blur, está no formulário) |
| Envio da imagem | clique em "Enviar imagem" → o arquivo entra pelo diálogo nativo e o status da cena vira `gerado` (`imagemEnviada_1`, `imagemEnviada_2`) |
| Mídia local | o `<img>` aponta para `youstudio-media://cache/<hash>.png` — nunca para a porta do backend (`evidencias/17-imagens-enviadas.png`) |
| Protocolo | o renderer busca a URL: `200`, `image/png`, 4 357 bytes |
| Export dos prompts | o `.md` salvo tem `## Cena 1`, `**Prompt:**` e **nenhuma** URL `http://127.0.0.1` (`exportUrlLocal`), com as imagens atuais ao lado (`exportImagensAoLado`) |
| Verificação imagem × narração | o job `verificacao` entra na fila (`verificacaoJobVisto`) e termina com a **falha honesta** na tela quando não há provedor (`verificacaoErroNaTela`) |
| Mapas e linhas do tempo | o modal abre, o elemento é criado **sem imagem** (o prompt é copiado para gerar fora) e a imagem é enviada pelo mesmo caminho (`imagemElementoEnviada`, `evidencias/18-elementos-visuais.png`) |
| Gate e avanço | "Aprovar e continuar" libera com todas as cenas com imagem e `POST /projects/:id/advance` leva a `etapaAtual = 'tags'` |

### 5.6.2 O que muda em relação ao app web: o arquivo entra pelo sistema operacional

No app web, a imagem chega por `<input type="file">` e o upload acontece no
renderer. No Desktop isso é proibido pelo contrato: o renderer não recebe
caminho nem os bytes de um arquivo de 10 MB.

O caminho adotado é o mesmo do roteiro e da narração:

```
renderer → window.youstudio.images.uploadScene(sceneId)
        → Main → dialog.showOpenDialog (o SO escolhe o arquivo)
        → Main lê os bytes, confere a assinatura (PNG/JPEG/WebP) e o limite de 10 MB
        → Main → API (POST /scenes/:id/image/upload, com o token, só no Main)
        → Main devolve a etapa inteira atualizada
```

O Electron não tem `webkitdirectory`, então o upload **em lote** também é um
diálogo do sistema: `showOpenDialog` com `openDirectory`. Quem associa o
arquivo à cena é o **número no nome** (`cena-001.png`, `001.png`) — as mesmas
regras do app web. Arquivos sem número reconhecível não são erro: viram
**problema** listado na tela ("não encontrei a cena pelo número do nome"), e o
lote continua.

### 5.6.3 O export dos prompts precisava de uma correção que o app web não tem

O Markdown do backend embute a URL da API:

```markdown
**Imagem atual:** ![Cena 1](http://127.0.0.1:41234/scenes/abc/image?v=2)
```

Fora do app essa URL não abre — e a porta muda a cada execução. O §6.6 do
contrato já apontava isso como "correção necessária". O Main resolve
**antes** de salvar: baixa a imagem atual da cena, salva em
`imagens/cena-001.png` ao lado do documento e reescreve a URL para o caminho
relativo `imagens/cena-001.png`. O `.md` resultante abre em qualquer
visualizador, com as imagens ao lado.

A prova confere as três coisas que importam: o documento tem o bloco da cena,
tem o prompt e **não** tem nenhuma URL `127.0.0.1`; e a pasta `imagens/` foi
criada ao lado.

### 5.6.4 A única parte que precisa de IA é a verificação

A verificação imagem × narração é um job que usa um modelo de **texto com
visão**. Sem provedor, o job entra na fila, o worker roda e a tela mostra o
motivo exato — sem inventar resultado:

```json
"verificacaoJobVisto": true,
"verificacaoConcluida": false,
"verificacaoErro": "A chave da Gemini não está configurada. Abra Configurações e informe GEMINI_API_KEY. …",
"verificacaoErroNaTela": true
```

Com a chave no cofre, o job chegou ao provedor e a resposta foi a cota da
conta ("a cota da conta foi excedida") — também honestamente visível na
tela. Nos dois casos o app **não** trava a etapa: a verificação é um aviso,
não um gate. O gate de avanço é o do produto (todas as cenas com imagem
atual).

### 5.6.5 Mapas e linhas do tempo: o backend precisou de uma flag

O app web cria o mapa/linha do tempo **e enfileira a geração da imagem**. No
Desktop a imagem também é criada fora, então criar o elemento deve **não**
enfileirar nada. A mudança foi pequena e compatível com o app web:

- `packages/shared`: `createVisualAssetSchema` ganhou `gerar: z.boolean().optional()`;
- `apps/api`: o `POST /projects/:id/visual` só enfileira o job `visual`
  quando `gerar !== false`.

O app web continua mandando `gerar` implícito (logo, `true`) e portanto
continua gerando pela IA. O Desktop manda `gerar: false` e o elemento nasce
só com o prompt.

### 5.6.6 O diálogo do sistema operacional não é clicável por script

O smoke não consegue abrir um `showOpenDialog`. A solução foi a mesma usada
com o FFmpeg: **um gancho explícito, só no modo `--smoke`**, por variável de
ambiente (`YOUSTUDIO_SMOKE_IMAGEM` e `YOUSTUDIO_SMOKE_EXPORT_DIR`). O
caminho do produto **não muda** — a fixture entra no lugar do diálogo e a
validação (assinatura, tamanho), o envio, a gravação no storage e o servido
pelo protocolo são exatamente os mesmos.

A imagem da fixture é um **PNG de verdade**, escrito à mão em
`apps/desktop/src/main/fixture-imagem.ts` (IHDR + IDAT + IEND, CRC-32
calculado): a prova continua offline e não depende de baixar nada.

## 5.7 Oitava rodada: prova 13 — etapa 6 (tags) na UI real

A etapa 6 foi portada do `apps/web` para o renderer Electron com o comportamento
do original: geração pela IA, edição manual (adicionar e remover), contador de
caracteres, aviso da faixa recomendada e gate de avanço.

### 5.7.1 O que a prova exercita

O roteiro entra por um caminho **sem IA de texto** (Markdown colado na etapa 3) e
as tags são **digitadas** — o caminho que não depende de provedor. Trecho do
`SMOKE_RESULT` do build empacotado:

```json
"avancouParaTags": true,
"etapaAtualAposImagens": "tags",
"paginaCarregou": true,
"estadoVazio": true,
"tagsNaTela": 2,
"tagsPersistiram": true,
"tagsNoBanco": ["economia familiar", "finanças pessoais"],
"totalCaracteres": 35,
"ordemPreservada": true,
"contadorNaTela": "35 de 500 caracteres · 2 tags",
"contadorConfere": true,
"limiteDeCaracteres": true,
"limiteNaoGravou": true,
"geracaoTerminou": true,
"erroDaGeracaoVisivel": true,
"tagsDepoisDaGeracao": 2,
"continueLiberado": true,
"avancouParaThumbnails": true,
"etapaAtualAposTags": "thumbnails",
"etapaSeguinteAvisa": true
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 6 | "Aprovar e continuar" na etapa 5 → aparece `tags-pagina` com o estado vazio ("Nenhuma tag ainda") (`evidencias/19-tags-vazias.png`) |
| Salvar tag digitada | digitar no campo e "Adicionar" → a tag entra na lista e no banco (`tagsPersistiram`, `tagsNoBanco`) |
| **Duas tags em sequência rápida** | o smoke **não** espera a primeira gravação antes da segunda — é o caso em que duas escritas se atropelam (ver §5.7.2) |
| Ordem preservada | `ordemPreservada: true` — a lista no banco é a mesma da tela, na mesma ordem (a ordem vai da mais ampla à mais específica) |
| Contador | `contadorNaTela` = "35 de 500 caracteres · 2 tags" e `contadorConfere: true` — o mesmo cálculo do YouTube Studio (separadas por vírgula), conferido contra o backend |
| Limite de 500 caracteres | uma tag de 520 caracteres é **recusada na tela** ("passaria do limite de 500 caracteres") e **não** chega ao banco (`limiteNaoGravou: true`) |
| Geração por IA (sem chave) | o job falha e a tela mostra o motivo exato ("A chave da Gemini não está configurada…"), **sem inventar tags** — e as tags manuais continuam lá (`tagsDepoisDaGeracao: 2`) |
| Gate e avanço | "Aprovar e continuar" libera com pelo menos uma tag; `POST /projects/:id/advance` leva a `etapaAtual = 'thumbnails'`, e a etapa 7 avisa que ainda não foi portada (`etapaSeguinteAvisa: true`) |

### 5.7.2 Esta rodada encontrou uma corrida de verdade

A primeira execução da prova reprovou — e não por engano da prova. As duas tags
foram digitadas em sequência rápida, e o resultado foi:

```json
"tagsNaTela": 2,          // a tela mostrava as duas
"tagsNoBanco": ["economia familiar"],   // o banco tinha uma
"contadorNaTela": "17 de 500 caracteres · 1 tags"   // e a tela voltou para uma
```

São dois defeitos, e os dois são do **produto** (o app web tem o mesmo padrão):

1. **Duas escritas sobrepostas.** O backend regrava a lista inteira
   (`deleteMany` + `createMany` em transação). Com dois `PUT` no ar ao mesmo
   tempo, **a que commitasse por último venceria** — e a ordem de chegada não
   é a ordem de commit. A tag digitada pelo usuário podia sumir.
2. **Resposta velha sobrescrevendo estado novo.** A primeira gravação voltava
   depois da segunda e trazia a lista antiga (`[tag1]`), que substituía a lista
   otimista `[tag1, tag2]` que o usuário já estava vendo.

A correção foi na tela, não na prova: as gravações agora passam por uma
**fila** (uma requisição por vez) e **só a resposta mais recente** pode mexer
no estado. A fila também serializa a geração por IA, que regrava a lista
inteira do mesmo jeito.

O efeito colateral útil: a prova deixou de precisar de `sleep`. Ela digita as
duas tags sem esperar e confere o **fato persistido** (o banco), não o estado
otimista da tela — porque a tela, por definição, mostra a tag antes de o
servidor confirmar.

### 5.7.3 Com a chave, a geração é real

Com a chave no cofre, o modelo escreveu as tags de verdade:

```json
"iaConfigurada": true,
"roteiroGeradoPelaIA": true,
"tagsDepoisDaGeracao": 22,
"erroDaGeracao": null,
"erroDaGeracaoVisivel": false
```

As 22 tags ficaram dentro dos limites do produto (25 tags, 500 caracteres) e
apareceram na tela com o botão de remover em cada uma
(`evidencias/21-tags-geracao.png`).

### 5.7.4 O limite de 500 caracteres é conferido antes do banco

O backend também recusa uma lista acima do limite
(`As tags passam de 500 caracteres. Remova algumas.`), mas a tela **não deixa
chegar lá**: a tag que estouraria o limite é barrada com a mensagem
"Essa tag passaria do limite de 500 caracteres" e o campo continua com o texto
(como no app web), para a pessoa poder encurtar. A prova confere as duas
coisas: a mensagem aparece e o banco não muda.

## 5.8 Nona rodada: prova 14 — etapa 7 (thumbnails) na UI real

A etapa 7 foi portada do `apps/web` para o renderer Electron com o comportamento
do original: quatro variações em 1280×720, o prompt de cada uma para copiar, o
texto que aparece na arte, o envio da imagem, a escolha da melhor e o export
dos prompts.

O ponto central da etapa no Desktop é o mesmo da etapa 5: **a imagem é criada
fora do app** (Google Flow, Nano Banana) e **enviada** para a variação. Não
existe botão de gerar imagem por IA na tela — e também não existe mock: a
variação sem imagem mostra o espaço reservado e o app não finge que o quadro
está pronto.

### 5.8.1 O que a prova exercita

O caminho principal da prova é o **sem IA**: as quatro variações são criadas
pelo botão "Criar 4 variações (sem IA)" (o novo
`POST /projects/:id/thumbnails/manual`), o texto da arte é digitado no app e
salvo no blur, a imagem é enviada pelo mesmo PNG real da etapa 5, a variação
escolhida é conferida no banco, o arquivo baixado é conferido no disco e o
`.md` dos prompts é conferido no disco. Trecho do `SMOKE_RESULT` do build
empacotado:

```json
"paginaCarregouThumb": true,
"estadoVazioThumb": true,
"variacoesCriadas": true,
"variacoesNoBanco": 4,
"variacoesSemImagem": true,
"variacoesDepoisDaGeracao": 4,
"textoSalvouNoBlur": true,
"textoNoBanco": "A história que mudou tudo",
"promptTemOTexto": true,
"imagemEnviada": true,
"temImagemNoBanco": true,
"mediaUrlThumb": "youstudio-media://cache/936b5a4d68e20d694e692fac471f5a20.jpg",
"protocoloThumb": { "status": 200, "tipo": "image/jpeg", "bytes": 18925 },
"escolhaNaTela": true,
"escolhidaNoBanco": [1],
"downloadSalvou": true,
"downloadTemBytes": true,
"downloadEhJpeg": true,
"exportouThumb": true,
"exportTemVariacao": true,
"exportTemPromptThumb": true,
"exportTemTexto": true,
"exportSemUrlLocal": true,
"continueLiberadoThumb": true,
"avancouParaDescricao": true,
"etapaAtualAposThumbnails": "descricao",
"etapaSeguinteAvisaThumb": true
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 7 | "Aprovar e continuar" na etapa 6 → aparece `thumbnails-pagina` com o estado vazio ("Nenhuma thumbnail ainda") (`evidencias/22-thumbnails-vazias.png`) |
| Quatro espaços **sem IA** | o botão "Criar 4 variações (sem IA)" cria as quatro variações com o texto em branco (`variacoesCriadas`, `variacoesNoBanco: 4`) — sem chave de IA a etapa **existe** |
| Texto da arte | digitar no campo e sair do campo salva no blur; a prova confere o **fato persistido** (`textoSalvouNoBlur`, `textoNoBanco`) e que o prompt devolvido pelo backend já traz o texto novo (`promptTemOTexto`) |
| Envio da imagem | o PNG real entra pelo diálogo nativo; o banco passa a ter imagem (`temImagemNoBanco`) e a miniatura é servida pelo protocolo `youstudio-media://` — `200`, `image/jpeg` (o backend recorta para 1280×720) (`evidencias/25-thumbnails-enviadas.png`) |
| Escolha | "Escolher" marca a variação; a tela passa a mostrar "Escolhida" e o banco guarda `escolhidaNoBanco: [1]` (`evidencias/26-thumbnails-escolhida.png`) |
| Download | o Main busca o binário e grava `thumbnail-1.jpg` no disco (`downloadSalvou`, `downloadTemBytes`, `downloadEhJpeg`) |
| Export dos prompts | um `.md` com os quatro prompts e **sem** URL `http://127.0.0.1` (`exportSemUrlLocal`) |
| Geração por IA (sem chave) | o botão "Gerar thumbnail" falha de forma **honesta** — "O modelo GEMINI_MODEL_TEXT não está configurado…" — e as quatro variações manuais continuam lá (`evidencias/27-thumbnails-erro-geracao.png`) |
| Gate e avanço | "Aprovar e continuar" libera com uma variação escolhida; `POST /projects/:id/advance` leva a `etapaAtual = 'descricao'`, e a etapa 8 **carrega de verdade** (`etapaSeguinteCarregouThumb: true` — quando a etapa 8 foi portada, a prova 14 deixou de esperar a tela de etapa pendente) |

### 5.8.2 A etapa não pode depender da IA para existir

No app web, as quatro variações nascem de `POST /projects/:id/thumbnails/generate`
— que chama o modelo de **texto** para sugerir quatro frases curtas. No
Desktop, isso significava que uma máquina sem chave de texto não tinha nem um
espaço para enviar a primeira thumbnail: a etapa inteira ficava bloqueada,
mesmo com as imagens prontas para serem feitas fora.

A correção foi uma **adição compatível** no backend:

```
POST /projects/:id/thumbnails/manual  →  cria as quatro variações sem IA
POST /projects/:id/thumbnails/generate →  como era (o app web segue usando)
```

O `manual` não apaga o que já existe: acrescenta as variações que faltam. O
prompt da thumbnail também foi ajustado: sem texto definido, ele pede imagem
**sem texto** (pedir `texto grande e legível …: ""` fazia a IA inventar
palavras).

### 5.8.3 Quase toda escrita desta etapa devolve a lista inteira

O upload, o texto e a escolha respondem com as **quatro variações** (o
backend devolve o estado do projeto). Duas respostas fora de ordem mostravam
um estado velho: o blur que salvava o texto voltava depois do upload e
sobrescrevia a miniatura recém-enviada. É o mesmo problema da etapa 6 (§5.7.2),
e a mesma correção: as escritas passam por uma **fila** no renderer — uma
requisição por vez, cada resposta aplicada na ordem em que a escrita
aconteceu.

### 5.8.4 O download é o caso novo do contrato

No app web, baixar a thumbnail é um `<a download>` apontando para a URL da
API. No Desktop isso é proibido: o renderer não monta link e não conhece a
porta. O caminho é o do roteiro e das imagens —

```
renderer → window.youstudio.thumbnails.download(thumbId, nome)
        → Main → api.fetchBinary('/thumbnails/:id/image')
        → Main → dialog.showSaveDialog (o SO escolhe onde o arquivo vai)
        → Main devolve só o caminho final
```

O nome sugerido pelo renderer (`thumbnail-1.jpg`) é normalizado no Main
(`nomeDeArquivo`): separador ou caractere estranho não vira caminho.

### 5.8.5 A etapa 5 estava trancada por um job lento

A prova 14 só-advançou quando a etapa anterior destravou — e a etapa anterior
estava esperando há mais de três minutos por um job de **verificação** (IA de
visão, timeout de 180 s por tentativa). O gate da etapa 5 exigia "nenhum job em
andamento", e a verificação imagem × narração é um job.

Isso contraria o produto em dois lugares: o app web calcula o gate só com as
imagens (`tudoPronto = total > 0 && pendentes === 0`) e o backend só exige as
imagens (`POST /projects/:id/images/approve` olha as cenas, não a fila). A
verificação é um **aviso**, não um gate — é o que o `05` já dizia na §5.6.4.
O gate voltou a ser "todas as cenas com imagem atual", e um job rodando
continua impedindo reenviar imagem.

### 5.8.6 Com a chave, a geração é real

Com a chave no cofre, o modelo escreveu os quatro textos de verdade:

```json
"geracaoTerminouThumb": true,
"erroDaGeracaoThumb": null,
"erroDaGeracaoVisivelThumb": false,
"variacoesDepoisDaGeracao": 4,
"textosDaGeracao": 4
```

E o avanço completo da cadeia funcionou no build empacotado:

```json
"avancouParaTags": true,
"avancouParaThumbnails": true,
"etapaAtualAposTags": "thumbnails",
"avancouParaDescricao": true,
"etapaAtualAposThumbnails": "descricao"
```

> **Nota sobre a máquina sem voz:** sem a chave do Fish Audio a narração
> falha e a etapa 4 não é aprovada — e o backend **recusa** pular etapas
> ("Conclua as etapas anteriores antes de avançar"). Numa máquina assim, as
> etapas 5, 6 e 7 funcionam e provam tudo, menos o **avanço** entre elas
> (`avancouParaDescricao: false`). O caminho completo precisa da narração.

## 5.9 Décima rodada: prova 15 — etapa 8 (descrição) na UI real

A etapa 8 foi portada do `apps/web` para o renderer Electron com o
comportamento do original: a descrição do vídeo, o aviso das duas primeiras
linhas (as que aparecem antes do "mostrar mais"), o card de capítulos com o
tempo e o tema de cada trecho, a cópia do texto e o avanço para a etapa 9.

O ponto central da etapa no Desktop é o mesmo tipo de regra das etapas 5 e
7: **a etapa não pode depender da IA para existir**. No app web, os capítulos
nascem dentro do `POST /projects/:id/description/generate`, que chama o modelo
de **texto** — sem chave, a tela ficava sem capítulos, e o YouTube só mostra
capítulos quando existem 3 ou mais.

### 5.9.1 O que a prova exercita

O caminho principal da prova é o **sem IA**: os capítulos são criados pelo
botão "Criar capítulos (sem IA)" (o novo
`POST /projects/:id/description/chapters`), a descrição é digitada e salva no
blur. O botão "Gerar descrição" também é exercitado: com chave, a descrição
é de verdade; sem chave, a falha aparece na tela com o motivo exato.

Trecho do `SMOKE_RESULT` do build empacotado **sem chave**:

```json
"paginaCarregouDesc": true,
"estadoVazioDesc": true,
"capitulosCriados": true,
"capitulosNoBanco": 2,
"temposDosCapitulos": true,
"capitulosTemTitulo": true,
"avisoCapitulosPoucos": true,
"textoSalvouNoBlurDesc": true,
"textoNoBancoDesc": "Um vídeo de teste.\n\nAssine o canal para não perder nada.",
"geracaoTerminouDesc": true,
"erroDaGeracaoDesc": "Não foi possível concluirO modelo GEMINI_MODEL_TEXT não está configurado. Abra Configurações e informe o nome do modelo.",
"erroDaGeracaoVisivelDesc": true,
"descricaoDepoisDaGeracao": "Um vídeo de teste.\n\nAssine o canal para não perder nada.",
"capitulosDepoisDaGeracao": 2,
"continueLiberadoDesc": true
```

E **com chave** (build empacotado, cofre com a chave do Gemini):

```json
"erroDaGeracaoDesc": null,
"erroDaGeracaoVisivelDesc": false,
"descricaoDepoisDaGeracao": "O preço do arroz subiu mais que sua renda?\nA inflação virou uma questão de sobrevivência prática.\n\nO vídeo discute o imp…",
"avancouParaVideo": true,
"etapaAtualAposDescricao": "video",
"etapaSeguinteAvisaDesc": true
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 8 | "Aprovar e continuar" na etapa 7 → a tela da descrição **carrega de verdade** (`etapaSeguinteCarregouThumb: true`) — a prova 14 foi ajustada, porque antes ela esperava a tela de etapa pendente |
| Estado vazio | a tela mostra "Os capítulos aparecem depois…" (`estadoVazioDesc`) (`evidencias/28-descricao-vazia.png`) |
| Capítulos **sem IA** | o botão "Criar capítulos (sem IA)" cria a lista a partir da linha do tempo real; o banco confirma o **fato persistido** — 2 capítulos, tempo no formato `mm:ss` e título preenchido (`capitulosCriados`, `capitulosNoBanco`, `temposDosCapitulos`, `capitulosTemTitulo`) (`evidencias/29-descricao-capitulos.png`) |
| Texto da descrição | digitar no campo e sair do campo salva no blur; a prova confere o texto no banco (`textoSalvouNoBlurDesc`, `textoNoBancoDesc`) |
| Geração por IA (sem chave) | o botão "Gerar descrição" falha de forma **honesta** — "O modelo GEMINI_MODEL_TEXT não está configurado…" — e o texto escrito à mão **continua no banco** (`evidencias/31-descricao-erro-geracao.png`) |
| Geração por IA (com chave) | a descrição real sai do modelo: gancho, resumo, bloco "Capítulos:", chamada para se inscrever e hashtags (`evidencias/30-descricao-geracao.png`) |
| Gate e avanço | "Aprovar e continuar" libera com a descrição preenchida; `POST /projects/:id/advance` leva a `etapaAtual = 'video'`. Na rodada da prova 15 a etapa 9 ainda avisava que não tinha sido portada (`etapaSeguinteAvisaDesc: true`); na prova 16 ela passou a ser a **tela de verdade** e a prova 15 foi ajustada (`etapaSeguinteCarregouVideo: true`) |

### 5.9.2 Os capítulos sem IA

O `POST /projects/:id/description/chapters` não inventou nada: ele reaproveita
o cálculo que o `/generate` já usava. Os **tempos** vêm das âncoras da linha
do tempo real (a cada ~3 minutos, sempre no começo de uma cena — o YouTube
só aceita tempos que existem no vídeo) e o **título** de cada capítulo sai da
narração da cena, que é o mesmo título de reserva que o `/generate` usa
quando o modelo não devolve um.

É a mesma ideia do `thumbnails/manual` da etapa 7: uma adição compatível no
backend, que o app web não usa e não precisa mudar.

### 5.9.3 Um limite do produto que a prova expôs

Cada capítulo começa no início de uma cena. O projeto do smoke tem **duas**
cenas de 21 s: as âncoras caem na mesma cena, a lista fica com 2 itens — e o
YouTube **só mostra capítulos com 3 ou mais**. A regra do backend é a mesma
do app web (não mudou), mas a tela agora **avisa**:

> "O YouTube só mostra capítulos com 3 ou mais. Aqui só deu para criar 2: cada
> capítulo começa no início de uma cena, e este vídeo tem poucas cenas."

Sem o aviso, a lista pareceria pronta e simplesmente não apareceria no
YouTube — o pior tipo de falha: silenciosa.

### 5.9.4 A geração pela IA reescreve tudo

O `POST /description/generate` troca a lista de capítulos e o texto da
descrição. Com o autosave no blur no mesmo campo, duas respostas fora de
ordem mostravam um estado velho (o texto digitado sumia, ou os capítulos
reapareciam depois de um upload). A correção é a mesma das etapas 6 e 7: as
escritas passam por uma **fila** no renderer — uma requisição por vez, cada
resposta aplicada na ordem em que a escrita aconteceu.

## 5.10 Oitava rodada: prova 16 — etapa 9 (vídeo final) na UI real

A etapa 9 foi portada do `apps/web` para o renderer Electron com o comportamento
do original: a prévia do vídeo, os ajustes (movimento de câmera, legendas e
música), a revisão final, a análise de áudio, a montagem do MP4 e os dois
downloads (o vídeo e o pacote do projeto).

É a etapa que **fecha o ciclo**: aqui o app entrega o arquivo. E é a etapa que
mais concentrou regras de runtime — o download de um arquivo grande, a música
que vem do disco do usuário, a montagem que depende de um binário externo
(FFmpeg) e que roda como **job**, e os ajustes que precisam ser gravados no
projeto, não só desenhados na tela.

### 5.10.1 O que a prova exercita

A prova tem duas rotas, e as duas importam:

- **sem narração** (sem a chave do Fish): a tela avisa **quais cenas** estão
  faltando, o botão de montar fica travado, e o resto da etapa (ajustes,
  música, revisão, análise de áudio, download do ZIP) é provado;
- **com narração**: o MP4 real é montado, baixado e conferido no disco.

Trecho do `SMOKE_RESULT` do build empacotado **sem narração**:

```json
"paginaCarregouVideo": true,
"faltandoMidiaVideo": [1, 2],
"totalSegundosVideo": 42,
"avisoFaltandoMidiaVideo": true,
"montarDesabilitadoSemMidiaVideo": true,
"efeitoNoBancoVideo": true,
"legendasDesligadasNoBancoVideo": true,
"legendasLigadasNoBancoVideo": true,
"tamanhoDaLegendaNoBancoVideo": 120,
"musicaNaTelaVideo": true,
"musicaNoBancoVideo": "musica-smoke",
"volumeMusicaNoBancoVideo": 40,
"revisaoVisivelVideo": true,
"itensDaRevisaoVideo": 16,
"bloqueiosDaRevisaoVideo": 1,
"analiseDeAudioVideo": true,
"montagemIniciadaVideo": false,
"mp4ProntoVideo": false,
"downloadZipSalvouVideo": true,
"downloadZipEhZipVideo": true
```

E **com narração** (build empacotado, voz do Fish Audio):

```json
"faltandoMidiaVideo": [],
"totalSegundosVideo": 75,
"resolucaoVideo": "1920x1080",
"bloqueiosDaRevisaoVideo": 0,
"montagemIniciadaVideo": true,
"statusDaMontagemVideo": "concluido",
"erroDaMontagemVideo": null,
"mp4ProntoVideo": true,
"botaoBaixarMp4VisivelVideo": true,
"downloadMp4SalvouVideo": true,
"downloadMp4TemBytesVideo": true,
"downloadMp4EhMp4Video": true,
"downloadZipSalvouVideo": true,
"downloadZipTemBytesVideo": true,
"downloadZipEhZipVideo": true
```

| Passo | Como é verificado |
|---|---|
| Chegar na etapa 9 | o avanço da etapa 8 (`POST /projects/:id/advance` → `etapaAtual = 'video'`) leva para a tela **de verdade**: a prova 15 foi ajustada, porque antes ela esperava a tela de etapa pendente (`etapaSeguinteCarregouVideo: true`) |
| O que falta para montar | a tela mostra as cenas sem narração ou imagem (`Faltam narração ou imagem atualizadas nas cenas: 1, 2. Volte às etapas 4 e 5.`) e o botão "Exportar vídeo (MP4)" fica travado (`evidencias/33-video-sem-midia.png`) |
| O FFmpeg | a tela pergunta ao backend (`api.diagnostics()` → `diag.ffmpeg`) e mostra o selo da origem ("FFmpeg do sistema", "empacotado" ou "configurado"); sem binário, o aviso no topo diz o que falta (`evidencias/32-video-etapa.png`) |
| Movimento de câmera | escolher "Zoom in" grava `efeitoCamera = 'zoom-in'` no projeto — conferido no banco, não no DOM (`efeitoNoBancoVideo`) |
| Legendas | ligar e desligar grava `legendasAtivas` no projeto (`legendasDesligadasNoBancoVideo`, `legendasLigadasNoBancoVideo`); o tamanho da fonte é salvo no blur e o valor gravado é conferido (`tamanhoDaLegendaNoBancoVideo: 120`) |
| Música | o arquivo entra pelo **diálogo nativo** (no smoke, uma fixture WAV gerada localmente no lugar do diálogo); a prévia toca pelo protocolo `youstudio-media://` e o nome fica no banco (`musicaNoBancoVideo: "musica-smoke"`); o volume é salvo no blur (`volumeMusicaNoBancoVideo: 40`) |
| Revisão final | a lista de verificação roda (16 itens, roteiro, fontes, imagens, duração, formato) e a API confirma (`itensDaRevisaoVideo`, `bloqueiosDaRevisaoVideo`) (`evidencias/34-video-revisao.png`) |
| Análise de áudio | o FFmpeg mede LUFS, true peak e silêncio por cena e da mixagem; a tabela aparece na tela (`analiseDeAudioVideo`) |
| Montagem | o botão enfileira o job `render`; a tela acompanha por polling de `GET /projects/:id/export` e mostra o progresso real (`evidencias/35-video-montagem.png`) |
| Download do MP4 | o Main baixa o binário e grava no disco; a prova confere o **cabeçalho** do arquivo (`ftyp` na posição 4) (`downloadMp4EhMp4Video`) |
| Download do ZIP | o mesmo caminho de download; a prova confere a assinatura `PK` (`downloadZipEhZipVideo`) (`evidencias/36-video-pacote.png`) |

### 5.10.2 O MP4 montado é real

O arquivo baixado pelo Main foi aberto com o `ffprobe` **fora** do app (a
mesma rodada das capturas `32`–`36`):

```text
codec_name=h264
width=1920
height=1080
codec_name=aac
format_name=mov,mp4,m4a,3gp,3g2,mj2
duration=74.566667
size=3937912
```

E o ZIP do projeto saiu com o conteúdo completo (e **sem nenhuma chave**):

```text
imagens/cena-001.png      audios/cena-001.wav
imagens/cena-002.png      audios/cena-002.wav
imagens/cena-003.png      audios/cena-003.wav
elementos-visuais/mapa-1.png
legendas.srt              tempos.json
musica/musica.wav         musica.txt
titulo.txt                tags.txt
descricao.txt             thumbnails/thumbnail-1-escolhida.jpg
projeto.json
```

### 5.10.3 O download vai do stream direto para o disco

O MP4 e o ZIP não passam pelo renderer: o Main chama `fetchToFile`, que
consome a resposta da API e escreve no arquivo **sem passar por um `Buffer`
inteiro em memória** — um vídeo de vários minutos não pode ser carregado na
memória do renderer nem atravessar o IPC como array de bytes. O
`showSaveDialog` do sistema decide o nome e o lugar; no smoke, a pasta é
`YOUSTUDIO_SMOKE_DOWNLOAD_DIR`.

O nome sugerido do MP4 é o **título do projeto** (normalizado no Main), e o
do ZIP é `pacote-video.zip`.

### 5.10.4 A música entra pelo sistema operacional

A música é um arquivo do **computador do usuário**, então a escolha é um
diálogo nativo (`showOpenDialog`) no Main, com validação de extensão e
limite de 30 MB. O renderer nunca vê o caminho: ele chama `music.upload` e
recebe o projeto já com a música.

A biblioteca local tem uma consequência específica: `MusicResponse.biblioteca`
traz o **caminho absoluto** da pasta de músicas do usuário. Esse campo é
removido pelo Main antes de a resposta chegar ao renderer (`semPastaBiblioteca`)
e quem abre a pasta é o Main (`files:openMusicLibrary` → `shell.openPath`).
Caminho de arquivo não é payload de renderer.

### 5.10.5 O ajuste tem que ser o que o usuário mexeu

Os controles de volume (tamanho da legenda e volume da música) gravam no
`onBlur` — mas o valor do *render* é o anterior quando o `input` e o `blur`
chegam no mesmo instante (arrastar o controle e sair dele de uma vez). O
valor gravado era o antigo. A correção foi guarda o valor em `ref`,
atualizada na hora do `onChange`.

O mesmo raciocínio apareceu no trilho de etapas: o avanço acontece no banco,
na etapa anterior, e o layout carregava o projeto **uma vez** — a etapa em que
o usuário estava aparecia como bloqueada. O layout agora recarrega o projeto
em segundo plano ao trocar de rota, sem desmontar a etapa.

### 5.10.6 A prévia não é o vídeo final

A prévia da etapa 9 é a **simulação**: as imagens das cenas com o movimento de
câmera e as legendas queimadas, desenhadas no renderer. Ela serve para
conferir o resultado antes de gastar minutos de montagem, mas o *seek* no MP4
final continua pendente — precisa que o arquivo montado seja servido pelo
protocolo `youstudio-media://`.

## 6. Repro
# dev (API + shell)
pnpm dev

# build + pacote + smoke
pnpm build
pnpm deploy:api
pnpm --filter @yt/desktop package
XDG_CONFIG_HOME=/tmp/ys ./release/linux-unpacked/youstudio --no-sandbox --smoke

# com capturas de tela das provas 9, 10, 11 e 12
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke

# prova 8: o binário do FFmpeg empacotado (opt-in; gate GPL)
node scripts/prepare-ffmpeg.mjs
pnpm package
XDG_CONFIG_HOME=/tmp/ys ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "origem": "empacotado"

# teste real de IA: precisa de um perfil com chave no cofre
cp -r /perfil/com-chave /tmp/ys-ia
XDG_CONFIG_HOME=/tmp/ys-ia YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "iaConfigurada": true, cenas geradas de verdade

# prova 11: a voz do Fish Audio (chave no cofre ou no ambiente)
XDG_CONFIG_HOME=/tmp/ys-ia FISH_API_KEY=… FISH_VOICE_ID=… \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "vozConfigurada": true, "cenasNarradas": 2, "protocolo": { "status": 200 }

# prova 12: a etapa 5 (imagens) — não precisa de IA, só do roteiro
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "imagemEnviada_1": true, "exportUrlLocal": true, "avancouParaTags": true

# prova 13: a etapa 6 (tags) — tem caminho sem IA (digitar e salvar)
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "tagsPersistiram": true, "limiteDeCaracteres": true, "avancouParaThumbnails": true

# prova 14: a etapa 7 (thumbnails) — caminho sem IA (criar as 4 variações à mão)
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "variacoesCriadas": true, "textoSalvouNoBlur": true, "mediaUrlThumb": "youstudio-media://…",
#   "escolhidaNoBanco": [1], "downloadSalvou": true, "exportouThumb": true
# (sem a voz do Fish Audio, "avancouParaDescricao" fica false: o backend não
#  pula etapas e a etapa 4 continua sem aprovação)

# prova 15: a etapa 8 (descrição) — caminho sem IA (criar os capítulos e digitar)
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "capitulosCriados": true, "capitulosNoBanco": 2, "temposDosCapitulos": true,
#   "textoSalvouNoBlurDesc": true, "continueLiberadoDesc": true
# (com a chave do Gemini: "erroDaGeracaoDesc": null e a descrição real no banco)

# prova 16: a etapa 9 (vídeo final) — sem narração: o caminho honesto
XDG_CONFIG_HOME=/tmp/ys YOUSTUDIO_SMOKE_SHOTS=1 \
  ./release/linux-unpacked/youstudio --no-sandbox --smoke
# → "avisoFaltandoMidiaVideo": true, "montarDesabilitadoSemMidiaVideo": true,
#   "montagemIniciadaVideo": false, "downloadZipEhZipVideo": true
# (com a voz do Fish Audio: "statusDaMontagemVideo": "concluido",
#  "downloadMp4EhMp4Video": true e o MP4 no disco da pasta de download)
```

O modo `--smoke` existe só para verificação automatizada e roda sem janela visível.

## 7. Conclusão

O núcleo do risco de runtime está eliminado: **Prisma + Nest + Electron + `userData` + token + `safeStorage` + mídia com Range + FFmpeg + fontes + UI real funcionam no artefato empacotado**, não apenas em dev. A Fase 3 já tem **oito** fatias verticais inteiras, verificadas por execução e não por inspeção: **Definições + Títulos + Configurações** (prova 9), **Roteiro + revisão editorial** (prova 10), **Narração + versões de áudio** (prova 11), **Imagens + storyboard** (prova 12), **Tags + SEO** (prova 13), **Thumbnails + testes A/B de CTR** (prova 14), **Descrição + capítulos + SEO** (prova 15) e **Vídeo final + publicação** (prova 16) — com geração por IA **realmente executada**, com chave no cofre, e com o **MP4 real montado e baixado** no build empacotado.

Sete lições que valem para as próximas etapas:

1. **Toda tela precisa de um caminho sem IA.** É o que permite verificar a interface numa máquina sem provedor configurado — e o que separa uma prova real de um mock. A etapa 5 é o caso mais puro: ela **não** tem caminho com IA porque, no Desktop, a imagem é criada fora do app — o que sobra (upload, export, verificação opcional, gate) é todo verificável offline. A etapa 7 é o mesmo caso com um PLUS: como a imagem também é criada fora, **a etapa inteira** é verificável offline — e para isso o backend ganhou um caminho sem IA para criar as quatro variações. A etapa 8 é o caso mais bonito: os capítulos **já eram calculados sem IA** (os tempos vêm da linha do tempo real), e o que faltava era o caminho HTTP que expõe esse cálculo — a feature não precisou de IA desde o começo, só de ser exposta. A etapa 9 não tem IA nenhuma — ela depende do **FFmpeg** e da narração, e é por isso que o caminho sem narração (a tela dizendo o que falta) também é um caminho provável.
2. **O harness também é código de produção do ponto de vista da prova.** `window.confirm`, `blur` em janela oculta e `capturePage()` em frame velho são três armadilhas que só apareceram dirigindo a UI de verdade. Cada uma delas foi corrigida no lugar certo: o app mudou (`files:confirm` nativo) ou o harness mudou (`focusout` explícito, janela visível), nunca o resultado da prova.
3. **Um arquivo que sai do app precisa abrir fora do app.** O Markdown exportado pelo backend embute a URL da API, que só existe enquanto o app roda. Reescrever a URL para um caminho relativo (e salvar a imagem ao lado) é parte do contrato do export, não um detalhe cosmético. E o arquivo **grande** (MP4, ZIP) não pode passar pelo renderer: o Main escreve direto do stream no disco.
4. **Escrita que regrava a lista inteira não pode ser concorrente.** O backend substitui a lista de tags (`deleteMany` + `createMany`); dois `PUT` ao mesmo tempo fazem a que commitar por último vencer, e a resposta antiga ainda sobrescreve o estado novo na tela. A correção foi serializar as gravações na tela — e a prova passou a conferir o **fato persistido**, não o estado otimista. A etapa 7 estendeu a mesma regra para as respostas que devolvem a lista de thumbnails, e a etapa 8 para as respostas que devolvem descrição e capítulos.
5. **Um gate mais estreito que o produto trava a etapa.** O gate da etapa 5 exigia "nenhum job em andamento", e a verificação imagem × narração é um job: com o provedor lento, a etapa ficava trancada por minutos e nenhuma etapa depois dela avançava. Gate de produto é o do **app web** e o do **backend** — o resto é espera indevida.
6. **Uma lista que a plataforma destino não aceita é uma falha silenciosa.** Os capítulos do projeto do smoke ficaram com 2 itens (cada capítulo começa no início de uma cena, e o vídeo tem 2 cenas) — e o YouTube só mostra capítulos com 3 ou mais. A regra do backend é a do app web e continua igual; o que mudou foi a tela, que agora avisa. Uma lista que parece pronta e não aparece no YouTube é pior do que uma mensagem de erro.
7. **A tela precisa mostrar a dependência externa antes de o usuário esperar por ela.** A montagem depende do FFmpeg: se ele não estiver no computador, esperar minutos para ver o render falhar é desperdício. A tela pergunta ao backend (`diag.ffmpeg`) e avisa no topo, com a origem do binário quando ele existe — a mesma ideia do "Origem da chave", aplicada ao FFmpeg.

O risco que sobrou é de duas naturezas, e nenhum dos dois bloqueia a Fase 3:

- **jurídico** — a distribuição do FFmpeg empacotado (GPL): a parte técnica está pronta e testada; a decisão de empacotar não é do código;
- **de produto** — a **importação** do projeto ZIP (`files.pick` + token de upload): o app web tem a tela, o Desktop não; o pacote exportado pela etapa 9 ainda não pode ser reaberto por dentro do app. Continua pendente também o *seek* no MP4 final servido pelo protocolo local.
