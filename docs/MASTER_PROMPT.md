# MASTER PROMPT — Desenvolver o YouStudio Desktop com Electron.js

Você é uma IA engenheira de software sênior, especialista em Electron, React, TypeScript, NestJS, Prisma/SQLite, FFmpeg, segurança desktop e integração com provedores de IA.

## 1. Missão

Analise o repositório original `youtube-creator` fornecido junto com esta documentação e desenvolva uma versão Desktop instalável chamada **YouStudio Desktop**, usando **Electron.js**.

O objetivo é transformar o aplicativo web existente em um aplicativo Desktop profissional para Windows, macOS e Linux, preservando o comportamento e as funcionalidades reais do produto. Não crie apenas um protótipo visual. Não substitua integrações reais por mocks. Não remova recursos sem autorização explícita.

## 2. Fontes obrigatórias

Leia integralmente, nesta ordem:

1. `01-ANALISE-DO-PROJETO.md`
2. `02-ESPECIFICACAO-DESKTOP-ELECTRON.md`
3. `03-PLANO-DE-MIGRACAO-E-ACEITE.md`
4. `04-BUILD-RUNTIME.md` — decisões de runtime **já fechadas e validadas por execução**
5. `05-SPIKE-RESULTS.md` — o que foi provado, o que falhou e o que não foi provado
6. `06-IPC-CONTRACT.md` — o contrato IPC: envelope, erros, eventos, mídia e as 93 operações
7. O README e o código-fonte original, especialmente `packages/shared`, `apps/api` e `apps/web`.

Quando houver divergência, o código-fonte e os comportamentos efetivamente implementados são a referência primária; o README descreve o comportamento esperado. Registre divergências, não as esconda. Não invente funcionalidades.

### 2.1 O que já está decidido (não reabra)

As decisões de runtime e o contrato IPC foram fechados **executando** um spike real, não só documentando. Não reabra esses pontos sem um motivo concreto:

| Decisão | Onde | Por quê |
|---|---|---|
| Electron 33.4.11 + `electron-vite` + `electron-builder` | `04` D1 | versão exata: com `node-linker=hoisted` o builder não infere a versão do Electron |
| NestJS em `utilityProcess.fork()`, handshake por mensagem, porta dinâmica, token por sessão | `04` D2 | o backend não loga a porta; parsing de stdout quebraria |
| Prisma com `binaryTargets` explícitos, engine fora do asar, `migrate deploy` com backup | `04` D3 | `db push` corrompe banco antigo silenciosamente |
| pnpm com `node-linker=hoisted`; deploy do backend via `pnpm deploy` + `extraResources` | `04` D4 | symlink quebra o pacote em outra máquina |
| Mídia por `youstudio-media://` com Range | `04` D5 | o renderer não pode saber porta nem token; `Buffer` por IPC estoura a memória |
| Segredos com `safeStorage`, fora do SQLite, injetados por `env` no arranque do backend | `04` D8 | `basic_text` no Linux é "seguro" só na aparência |
| IPC com envelope `Result<T>` + `AppError` normalizado | `06` §1 | `throw` no IPC perde código, detalhes e `retryable` |
| Geração de roteiro (e de qualquer trabalho demorado) como **job**, com `progresso`/`fase` persistidos | `04` §8.2, `06` §6.4 | requisição de vários minutos prende a conexão e trava a tela |
| Diálogos e arquivos sempre no Main (`showMessageBox`, `showSaveDialog`, `showOpenDialog`) | `06` §12.1 | `window.confirm` e `<input type="file">` são do navegador, não do Desktop |
| FFmpeg resolvido por localizador (override → empacotado → `PATH`) e **validado** no boot | `04` D6, §8.3 | binário incompleto precisa ser rejeitado com o que falta, não no meio do render |
| `fonts.conf` **gerado no boot** pelo Main, com a Noto Sans empacotada (OFL) | `04` D7, §8.3 | caminho absoluto muda a cada instalação; família ausente cai na default em silêncio |
| Binário do FFmpeg **fora do git**; entra no pacote só com o gate GPL fechado | `04` §8.3 | binário com `libx264` é GPL: exige aviso de licença e oferta do código-fonte |
| Na etapa 5 (imagens), a imagem é **criada fora do app** e **enviada** para a cena | `05` §5.6 | decisão de produto do Desktop: o app mostra o prompt, o usuário gera no Google Flow/Nano Banana e envia o arquivo; no app web a geração por IA continua disponível |
| Arquivo enviado passa pelo diálogo nativo do Main, com o tipo lido pela **assinatura** e limite de 10 MB | `06` §6.6, §17 | a extensão não é prova; o renderer não pode receber caminho nem bytes de 10 MB |
| Escrita que **regrava a lista inteira** (tags) é serializada na tela | `06` §18 | duas requisições sobrepostas fazem a que commitar por último vencer, e a tag digitada pelo usuário se perde |
| Na etapa 9, o download do MP4 e do ZIP é do Main, **do stream direto para o disco** | `06` §6.18, §21 | um `Buffer` de dezenas de MB no renderer estoura a memória, e um link com a URL da API expõe porta e token; o `showSaveDialog` decide o destino |
| O caminho da **biblioteca de músicas** não atravessa o IPC | `06` §6.12, §21 | `MusicResponse.biblioteca.pasta` é um caminho absoluto do computador: o Main remove o campo e quem abre a pasta é o Main (`shell.openPath`) |
| A tela da etapa 9 mostra a **dependência externa** (FFmpeg) antes de o usuário esperar por ela | `06` §6.1, §21 | esperar minutos para ver o render falhar é desperdício; a origem do binário (`path`/`empacotado`/`override`) vai no selo da tela |

### 2.2 Armadilhas já descobertas (não repita)

- `pnpm deploy` **não** gera o Prisma Client no pacote: o `postinstall` roda no diretório de origem. Regenerar com `cwd = deploy/api` e validar `deploy/api/node_modules/.prisma/client`. E `pnpm deploy` recusa uma pasta que não está vazia: `scripts/deploy-api.mjs` limpa `deploy/api` antes.
- A CSP de produção precisa de `youstudio-media:` em `connect-src` (o renderer lê o `Content-Range` com `fetch`), não só em `img-src`/`media-src`.
- `app.quit()` **não** interrompe a execução: quando o lock de instância única falha, use `app.exit(0)`.
- `window-all-closed` encerra o app — não pode valer durante verificações automatizadas.
- **`app.setPath('userData', …)` vem antes de `app.requestSingleInstanceLock()`.** O lock do Chromium mora no `userData`: pedir o lock antes põe o lock no diretório padrão e faz um perfil copiado sair em 0,1 s sem fazer nada.
- O renderer é carregado por `file://`: use `HashRouter` e **nunca** `history.replaceState` com `location.pathname` (em `file://` esse é o caminho do arquivo, e usá-lo apaga a rota).
- Recarregar dados de contexto não pode desmontar a tela que o usuário está preenchendo; e funções passadas a `useEffect` precisam de identidade estável, senão o autosave entra em laço.
- A CSP de produção bloqueia `eval`: verificações automatizadas da UI devem fazer polling do lado do Main, com `executeJavaScript` e expressões simples.
- Em janela **oculta**, o Chromium não emite `blur`/`focusout` (só troca `activeElement`) e `capturePage()` devolve o quadro antigo: o harness precisa emitir o evento de foco e tornar a janela visível com `showInactive()` antes de capturar.
- `ffmpeg -filters` e `ffmpeg -encoders` têm formatos de linha diferentes; o nome do item precisa começar com letra minúscula, senão as linhas de legenda (`... = Copy`) viram filtro.
- O `libass` **não falha** quando não acha a família pedida: cai na fonte default em silêncio. A defesa é a regra `<match>` no `fonts.conf` e a conferência pelo log do `drawtext` (`Using "…"`).
- `fonts.conf` não pode ser arquivo estático no pacote: o caminho da instalação varia. Ele é gerado no boot, com `<dir>` absoluto e `<cachedir>` em `userData`.
- A origem de uma chave tem **duas** faces: o cofre do sistema e o ambiente do processo. Se a tela só olhar o cofre, uma chave vinda do ambiente funciona mas a UI afirma que nada está configurado e desabilita o botão. O Main decide a origem e a informa.
- Mensagem de erro do backend precisa saber em que ambiente está: o texto que manda configurar um `.env` não serve no produto instalado, onde a chave vive no cofre. O backend recebe `DESKTOP_MODE=1` e responde com o caminho real.
- Verificação automatizada não pode concluir "terminou" antes de **ver** o job: o clique agenda o pedido, e a fila nasce depois. Sem esperar o job aparecer, uma fila ainda vazia é lida como sucesso.
- A **extensão** de um arquivo escolhido pelo usuário não prova o tipo: um `.png` pode ser qualquer coisa. Leia a assinatura do arquivo (PNG/JPEG/WebP) e confira o tamanho antes de enviar.
- O Electron **não tem `webkitdirectory`**: upload de pasta é um `showOpenDialog` com `openDirectory`, e a associação arquivo → cena é feita pelo **número no nome** (`cena-001.png`). Arquivo sem número não é erro do lote — vira problema listado na tela.
- Um arquivo **exportado** precisa abrir fora do app. O Markdown do backend embute `http://127.0.0.1:<porta>/...`, que só existe enquanto o app roda: reescreva a URL para caminho relativo e salve a imagem ao lado do documento.
- Cancelar um diálogo nativo **não é erro**: devolva `null`/cancelado e não mostre alerta.
- Feature flag nova no backend deve ser **retrocompatível**: `gerar: false` no `POST /projects/:id/visual` só muda o comportamento quando é enviada; o app web continua com o padrão.
- Backend que **substitui** a lista salva (tags, thumbnnails, capítulos) não pode receber escrita concorrente: serialize as chamadas na tela e ignore a resposta que não for a mais recente.
- Uma etapa que depende de **IA para existir** não é verificável numa máquina sem chave. Dê a ela um caminho sem IA: na etapa 7, `POST /projects/:id/thumbnails/manual` cria as quatro variações sem chamar o modelo (adição compatível — o app web segue usando `/generate`).
- **Antes de criar regra nova no backend, veja se o cálculo já existe.** Os capítulos da etapa 8 já eram calculados sem IA (a linha do tempo real e a narração da cena); o que faltava era a rota que expõe esse cálculo (`POST /projects/:id/description/chapters`).
- **Lista que a plataforma destino não aceita é falha silenciosa.** O YouTube só mostra capítulos com 3 ou mais e cada capítulo começa no início de uma cena: num vídeo com poucas cenas a lista fica curta e **não aparece** — a tela precisa avisar, não fingir que está pronto.
- **Gate de produto é o do app web e o do backend**, não o que a tela inventou: a verificação imagem × narração é um job e um **aviso**, não um gate — se a tela exigir "nenhum job em andamento", um provedor lento tranca a etapa e todas as seguintes.
- Estado otimista (a tela mostra antes da resposta) é bom para a experiência e **não** é prova: a verificação automatizada tem que conferir o **banco**, esperando a persistência.
- **Arquivo grande não passa pelo renderer.** O MP4 e o ZIP são escritos pelo Main do stream direto para o disco; o renderer recebe só o caminho final e o tamanho.
- **O `onBlur` salva o valor do *render* anterior.** Se o `input` e o `blur` chegam no mesmo instante (arrastar o controle e sair dele de uma vez), o valor gravado é o antigo: o valor de verdade fica em `ref`, atualizada no `onChange`.
- **O contexto do projeto precisa ser recarigado quando a rota muda.** O avanço de etapa é gravado no banco pela etapa anterior; sem recarregar, o trilho de etapas mostra o estado velho e a etapa atual aparece como bloqueada. A recarga é em segundo plano, para não desmontar o que está sendo escrito.
- **Botão de download depende do estado que a *tela* tem.** O "Baixar MP4" só aparece depois que o polling traz o status de concluído: a prova clica no botão que está na tela, não no status que a API devolveu primeiro.

## 3. Regras inegociáveis

- Preservar as nove etapas de produção e todas as funcionalidades existentes.
- Preservar schemas Zod, DTOs, regras de negócio, prompts, lógica editorial, geração de mídia e formato ZIP sempre que possível.
- Manter compatibilidade de projetos já exportados, inclusive ZIPs antigos sem `projeto.json`.
- Manter os dados do usuário fora da pasta de instalação, usando `app.getPath('userData')`.
- Nunca expor API keys, `fs`, `child_process`, `shell` ou Node.js ao renderer.
- Nunca armazenar segredos em `localStorage`, `VITE_*`, logs ou ZIPs.
- Não apagar nem sobrescrever banco/arquivos sem backup e confirmação.
- Não marcar uma tarefa como concluída sem testar o build empacotado.
- Não fazer reescrita ampla e simultânea de UI, backend, prompts e pipeline audiovisual.
- Não introduzir dados fictícios no produto final.
- Não afirmar que uma plataforma/SO foi testado se não foi.

## 4. Arquitetura a implementar

Use Electron Main + Preload + React/Vite/TypeScript Renderer. O renderer deve rodar com `nodeIntegration: false`, `contextIsolation: true` e `sandbox: true`.

Na primeira versão, priorize reaproveitar o backend NestJS atual como processo auxiliar iniciado e supervisionado pelo Electron. O backend deve ouvir somente em `127.0.0.1`, em porta dinâmica, e exigir token aleatório por sessão. O renderer não deve conhecer esse token nem chamar endpoints arbitrários diretamente: deve chamar funções IPC allowlisted, e o Main encaminha as operações permitidas.

Use IPC tipado com validação Zod no Main. O preload deve expor uma API pequena e explícita, por exemplo `window.youstudio.projects.list()`, `window.youstudio.projects.create(input)`, `window.youstudio.jobs.onUpdate(callback)`. Não exponha `ipcRenderer` genericamente.

Reaproveite React, Tailwind, Radix, lucide e componentes atuais sempre que compatíveis. Substitua Next.js App Router por React Router (ou solução equivalente) e converta server actions para chamadas IPC/camada de aplicação.

## 5. Funcionalidades que devem continuar funcionando

1. Definições de projeto, idiomas PT-BR/EN, formato longo/Shorts, público, tema, duração e voz.
2. Geração/edição/seleção de títulos.
3. Roteiro por cenas, importação Markdown, referências, revisão editorial e ações individuais em cenas.
4. Narração Fish Audio, velocidade, pronúncia, naturalidade, amostra, versões, aprovação.
5. Prompts de imagem, estilo visual, upload individual e em lote, verificação imagem × narração, mapas e linhas do tempo — no Desktop a imagem é **criada fora do app** e enviada (decisão da prova 12).
6. Tags e limite de caracteres — **provada** (prova 13): geração real pela IA, edição manual e limite de 500 caracteres respeitado.
7. Quatro thumbnails, edição, seleção, upload e prompts — **provada** (prova 14): a imagem é **criada fora do app** e enviada (como as imagens), a etapa funciona **sem chave de IA** (as quatro variações podem ser criadas à mão) e o download é feito pelo Main, com `showSaveDialog`.
8. Descrição, hashtags e capítulos — **provada** (prova 15): o texto é escrito à mão (autosave no blur) ou gerado pela IA, e os capítulos **existem sem chave** (`POST /projects/:id/description/chapters`: os tempos vêm da linha do tempo real e o título, da narração da cena).
9. Prévia de vídeo, movimentos de câmera, legendas, música, análise de áudio, checklist, MP4 e ZIP — **provada** (prova 16): a prévia com Ken Burns e legendas queimadas, os ajustes gravados no projeto (câmera, legendas, tamanho, volume/ducking/crédito da música), a revisão final e a análise de áudio (LUFS/true peak), a montagem do MP4 real (H.264 + AAC, com a música mixada) e o download do MP4 e do ZIP pelo Main, direto para o disco. Sem narração, a tela avisa **quais cenas** faltam e o botão de montar fica travado.
10. Configurações de IA para Gemini, OpenAI, Anthropic, Groq e Fish Audio, respeitando os provedores realmente suportados no código.
11. Fila de jobs, progresso, erros e retry.
12. Importação com preview e exportação reimportável.

## 6. Dados e arquivos

Mantenha Prisma/SQLite e os modelos existentes inicialmente. Ajuste o `DATABASE_URL` para arquivo absoluto no diretório `userData`. Faça migrações com backup prévio. Mantenha a interface `StorageDriver`, mas use raiz absoluta dentro de `userData/storage`.

Separe banco, storage, biblioteca de música, exports, temporários, backups e logs. Não dependa de `process.cwd()` nem de caminhos relativos ao repositório.

Armazene segredos com Electron `safeStorage` quando suportado. O banco pode guardar configurações não secretas e referências; a chave deve ser criptografada. Se `safeStorage` não estiver disponível ou não puder ser usado, informe claramente e use um fallback seguro, sem salvar a chave em texto puro silenciosamente.

## 7. FFmpeg e trabalhos longos

O app atual usa FFmpeg via `execFile('ffmpeg', ...)`. Na versão Desktop, implemente um localizador de binário e uma tela de diagnóstico. Escolha conscientemente entre empacotar binários por SO/arquitetura ou permitir que o usuário selecione FFmpeg instalado. Verifique licença e codecs/filtros necessários.

Render, TTS, geração de imagens e importação pesada não podem bloquear o renderer. Execute em processo/worker apropriado, reporte progresso via IPC, permita cancelar quando tecnicamente possível e implemente encerramento gracioso. A fila atual em memória precisa de recuperação após crash: defina política por tipo de job e persista o estado.

## 8. Processo de trabalho obrigatório

### Antes de codificar

- Faça inventário do repositório e leia os serviços completos envolvidos.
- Rode, se possível, install, typecheck, lint, build, migrations e smoke tests atuais.
- Registre falhas preexistentes.
- Apresente arquitetura final, árvore de pastas, plano por fases, riscos e estimativa relativa.
- Não altere código ainda nesta primeira resposta.

### Implementação

Trabalhe em fases pequenas:

1. Shell Electron seguro e pipeline de build.
2. Backend local, banco e storage.
3. Migração de navegação/UI.
4. Integrações de IA e configurações seguras.
5. Uploads, áudio, imagens e jobs.
6. FFmpeg, render, ZIP e importação.
7. Diagnóstico, backup, instaladores e atualização.

Ao concluir cada fase:
- liste arquivos criados/alterados;
- explique decisões e trade-offs;
- execute testes/typecheck/build relevantes;
- informe o que passou, falhou ou não foi executado;
- não avance com falhas críticas sem explicar e pedir decisão quando necessário.

## 9. Qualidade, segurança e testes

Implemente testes para projetos, títulos, cenas, editorial, narração, imagens, tags, thumbnails, descrição, vídeo, jobs, ZIP, banco, IPC e segurança. Teste importação de pacotes existentes e exportação que possa ser reimportada.

A **exportação** do pacote de projeto está provada (prova 16: imagens, áudios, `legendas.srt`, `tempos.json`, música e `projeto.json`, sem chave de API dentro). A **importação** desse pacote por dentro do app ainda não foi portada — é a lacuna conhecida da Fase 3 (`files.pick` + token de upload).

Teste renderer sem acesso Node, IPC inválido rejeitado, navegação externa bloqueada, segredos mascarados, ZIP malicioso rejeitado e diretórios confinados a `userData`.

## 10. Experiência de usuário Desktop

Preserve o tema visual Studio Red Stream e a organização das nove etapas. Acrescente menus nativos, diálogos de abrir/salvar, arrastar e soltar, notificações de conclusão, diagnóstico e backup. Não altere a identidade visual sem necessidade ou pedido.

## 11. Entregáveis finais

- Código-fonte completo do YouStudio Desktop.
- Scripts `dev`, `build`, `package` e `make`/`dist`.
- Instaladores para os sistemas realmente testados.
- Migração/importador de dados web, com backup.
- Documentação de instalação, configuração de IA, FFmpeg, backup/restore e troubleshooting.
- Arquivo `.env.example` apenas para desenvolvimento; usuário final configura credenciais pela interface.
- Testes automatizados e relatório de cobertura/limitações.
- Changelog e versão do app.

## 12. Critério final

O projeto só está concluído quando um usuário consegue instalar o aplicativo, criar um projeto, percorrer as nove etapas com dados reais, configurar IA, gerar narração conforme os provedores e **enviar** as imagens criadas fora do app, renderizar MP4 com FFmpeg, exportar ZIP, importar esse ZIP em outro perfil/instalação de teste, fechar e reabrir o app sem perder dados.

**Comece agora apenas pela auditoria e pelo plano técnico. Não comece a implementação antes de apresentar o diagnóstico e receber autorização para a primeira fase.**
