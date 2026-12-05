# 02 — Especificação técnica do YouStudio Desktop (Electron)

## 1. Objetivo

Transformar o YouStudio web em uma aplicação Desktop instalável para Windows, macOS e Linux, mantendo as nove etapas, os dados existentes, as integrações de IA, a produção audiovisual e a compatibilidade de projetos ZIP.

## 2. Stack recomendada

| Camada | Tecnologia proposta | Observações |
|---|---|---|
| Desktop shell | Electron (versão estável atual no início do desenvolvimento) | Janela, lifecycle, menus, updater e integração SO |
| Renderer | React + Vite + TypeScript | Substitui Next.js App Router; não precisa de SSR para app local |
| UI | Reaproveitar Tailwind, Radix, lucide e componentes atuais | Preservar tema Studio Red Stream |
| Backend local | NestJS atual em processo auxiliar/utility process ou processo filho controlado pelo Electron | Reaproveitar controllers/services no primeiro ciclo; bind localhost dinâmico |
| Comunicação | Preload + IPC tipado; renderer não acessa Node nem API arbitrária | Main encaminha chamadas autorizadas ao backend local |
| Persistência | Prisma + SQLite | Banco no `app.getPath('userData')` |
| Arquivos | Storage local com raiz em `userData` | Projetos, áudio, imagens, música, exports e temporários separados |
| IA | Manter camada `AiService` e provedores | Segredos guardados em cofre do SO |
| Mídia | FFmpeg empacotado ou dependência gerenciada | Verificação de versão, codecs, filtros e fontes |
| Build | electron-builder ou Electron Forge | Assinatura/notarização e instaladores por SO |
| Testes | Vitest + React Testing Library + Playwright/Electron ou Spectron successor suportado | Testes de serviço, UI e smoke de pacote |

Versões exatas devem ser escolhidas e travadas no início do projeto, verificando compatibilidade de Node/Electron/Prisma e arquitetura de CPU.

## 3. Arquitetura alvo

```text
┌──────────────────────────────────────────────────────────────┐
│                         Electron App                          │
│                                                              │
│  ┌────────────────────────────┐   ┌────────────────────────┐  │
│  │ Renderer (React + Vite)    │   │ Main Process           │  │
│  │ UI, rotas, estado, player  │◄─►│ Window/lifecycle/menu  │  │
│  │ sem Node.js                │   │ IPC, paths, safeStorage│  │
│  └────────────────────────────┘   └───────────┬────────────┘  │
│              ▲                                │               │
│              │ typed API                      │ controla      │
│  ┌───────────┴────────────┐       ┌───────────▼────────────┐  │
│  │ Preload (contextBridge)│       │ Backend local NestJS  │  │
│  │ API allowlist          │       │ API/serviços/jobs     │  │
│  └────────────────────────┘       └───────┬─────────┬──────┘  │
│                                          │         │         │
│                                    ┌─────▼───┐ ┌──▼───────┐  │
│                                    │ SQLite  │ │ Storage  │  │
│                                    │ Prisma  │ │ userData │  │
│                                    └─────────┘ └──────────┘  │
│                                          │         │         │
│                                    ┌─────▼─────────▼──────┐  │
│                                    │ FFmpeg / workers     │  │
│                                    └──────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
                  │ HTTPS de saída (somente backend)
       ┌──────────┼─────────────┐
       ▼          ▼             ▼
    Gemini    OpenAI/etc.   Fish Audio
```

### 3.1 Estratégia de migração do backend

**Estratégia preferida para a primeira versão:** manter NestJS e seus serviços, executando a API local como processo auxiliar iniciado e encerrado pelo Electron. A API deve ouvir somente em `127.0.0.1`, em porta dinâmica, protegida por token aleatório de sessão. O renderer não conhece a porta/token; chama métodos IPC allowlisted, e o Main faz as requisições internas.

Vantagens: reaproveita serviços, controllers, validações e Prisma; reduz risco de reescrever o pipeline de vídeo. Mais tarde, partes do backend podem migrar gradualmente para serviços internos chamados diretamente via IPC.

**Não fazer:** expor `ipcRenderer` inteiro, `require`, `fs`, `child_process`, `shell` ou uma função genérica `invoke(channel, payload)` sem allowlist ao renderer.

### 3.2 Alternativa

Se a IA optar por rodar NestJS dentro do mesmo processo Main, deve demonstrar que o servidor HTTP/Express não bloqueia o ciclo de eventos do Electron, que o encerramento é limpo e que o pacote funciona nos três sistemas. Não misturar duas estratégias sem justificativa.

## 4. Segurança obrigatória do Electron

Configurar `BrowserWindow` com:

```ts
webPreferences: {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
}
```

Requisitos adicionais:

- CSP restritiva no renderer; sem `unsafe-eval` em produção.
- Validar todos os argumentos IPC com Zod no Main.
- Expor apenas funções específicas: `projects.list`, `projects.create`, `projects.update`, `projects.delete`, `titles.generate`, `scenes.update`, `narration.generate`, `exports.render`, etc.
- Nunca expor APIs Node arbitrárias.
- Navegação externa deve abrir no navegador padrão via `shell.openExternal` com validação de protocolo/domínio.
- Bloquear novas janelas não autorizadas e navegação fora do app.
- Não colocar chaves de IA em `VITE_*`, código React, localStorage, logs ou exports.
- Usar `safeStorage` para criptografar chaves quando disponível; fallback deve alertar se o cofre do sistema não estiver disponível.
- Redigir segredos de mensagens de erro e telemetria.
- Atualização automática somente com artefatos assinados e canal confiável.
- Importação ZIP deve validar caminhos, symlinks, tamanho total, tamanho descompactado, quantidade de arquivos e extensões permitidas.

## 5. Organização sugerida do novo repositório

```text
youstudio-desktop/
├── apps/
│   ├── desktop/
│   │   ├── src/main/          # Electron main
│   │   ├── src/preload/       # bridge tipada
│   │   └── src/renderer/      # React + Vite
│   └── api/                   # NestJS adaptado para modo desktop
├── packages/
│   ├── shared/                # manter schemas/DTOs atuais
│   ├── desktop-contracts/     # tipos e schemas IPC
│   └── ui/                    # opcional, componentes compartilhados
├── resources/
│   ├── ffmpeg/                # binários por plataforma, se licenciável
│   └── fonts/                 # fontes distribuíveis e licenças
├── scripts/
├── docs/
├── package.json
└── pnpm-workspace.yaml
```

Pode manter o layout atual de monorepo se facilitar. Não é obrigatório renomear todos os pacotes antes de ter a aplicação rodando.

## 6. Mapeamento Next.js → Electron renderer

| Atual | Desktop |
|---|---|
| Next App Router `app/page.tsx` | React Router: rota inicial `/` |
| `app/configuracoes/page.tsx` | rota `/configuracoes` |
| `app/projetos/[id]/...` | rotas `/projetos/:id/...` |
| Server actions | funções IPC explícitas ou chamadas à camada de aplicação |
| `NEXT_PUBLIC_API_URL` | removido do renderer |
| `apps/web/lib/api.ts` | client tipado que chama `window.youstudio.*` |
| polling HTTP | eventos IPC + polling de fallback |
| download por URL HTTP | diálogo Save As via Main e gravação segura |
| upload `<input type=file>` | renderer seleciona arquivo e envia path/token temporário via IPC; validar e copiar no Main |
| `next/image` (se usado) | `<img>` local segura ou protocolo local controlado |
| Next metadata/layout | `index.html`, layout React e menu nativo |

Preservar rotas e URLs internas para que a navegação continue familiar. O estado de formulário deve ser salvo como hoje.

## 7. Dados, banco e armazenamento

### 7.1 Diretórios

Usar `app.getPath('userData')`, com estrutura versionada:

```text
<userData>/
├── database/
│   └── youstudio.sqlite
├── storage/
│   ├── projects/<projectId>/
│   ├── music-library/
│   ├── exports/
│   └── temp/
├── logs/
├── backups/
└── config/
```

Não usar a pasta de instalação, `process.cwd()` ou paths relativos do repositório como local de dados persistentes.

### 7.2 Migração do SQLite atual

- Preservar schema e migrations Prisma; configurar `DATABASE_URL` para arquivo absoluto sob `userData/database`.
- Executar migrações em inicialização com tratamento de erro e backup pré-migração.
- Criar assistente de primeira inicialização para detectar/importar banco e storage da instalação web anterior.
- Nunca sobrescrever banco existente sem backup e confirmação.
- Oferecer backup manual e automático, restauração validada e exportação de diagnóstico sem segredos.
- Habilitar WAL e configurar timeout/PRAGMA de forma testada; não copiar um banco aberto sem estratégia consistente.

### 7.3 Storage

Manter interface `StorageDriver`, implementar driver desktop com path raiz absoluto, validação contra traversal e operações atômicas. Separar arquivos temporários dos assets definitivos. Definir política de limpeza para temporários e render incompleto.

## 8. Migração e gestão de segredos de IA

Provedores de texto identificados: Gemini, OpenAI, Anthropic e Groq. Fish Audio é usado para TTS. Gemini também é usado para imagem.

- Manter os mesmos campos de modelo e provedores enquanto compatíveis.
- A tela Configurações deve permitir inserir, testar, mascarar, substituir e remover credenciais.
- Guardar API keys com `safeStorage`; no banco manter metadados/configurações não secretas.
- Se houver fallback de texto, mostrar no job qual provedor respondeu, sem expor credenciais.
- `FISH_API_KEY`, `FISH_VOICE_ID` e `FISH_MODEL_TTS` devem ser configuráveis na interface, não exigir edição manual de `.env`.
- Definir timeouts, cancelamento, retry com backoff e limites de concorrência.
- Não alterar prompts ou schemas de resposta sem testes de regressão com exemplos de referência.

## 9. Processamento audiovisual

### 9.1 FFmpeg

Criar `FfmpegLocator` para descobrir binário empacotado ou caminho externo configurado. Na tela Diagnóstico, exibir versão, codecs e filtros necessários. Não assumir que FFmpeg esteja no PATH.

- Empacotar binário por SO/arquitetura apenas após revisão de licença e distribuição.
- Alternativa: permitir apontar para FFmpeg instalado pelo usuário.
- Testar `zoompan`, `crop`, `rotate`, `silencedetect`, `loudnorm`, libass/subtitles e H.264/AAC.
- Testar fontes Noto Sans e fallback; incluir somente fontes cuja licença permita redistribuição.
- Executar render fora do processo UI e reportar progresso/cancelamento.
- Evitar concatenar arquivos com caminhos fornecidos diretamente pelo usuário sem normalização.

### 9.2 Tarefas longas

A fila atual permite no máximo dois jobs simultâneos e guarda estado no banco, mas a fila é em memória. Para Desktop:

- persistir estado, payload mínimo, progresso, timestamps, tentativas e logs redigidos;
- recuperar jobs após crash: decidir por tipo se retoma, reinicia ou marca como interrompido;
- oferecer cancelar, pausar quando possível, tentar novamente e abrir log;
- usar concorrência configurável, começando com 1 render + 1 tarefa leve ou limite conservador validado por memória;
- não iniciar dois renders pesados simultâneos por padrão;
- emitir eventos de progresso para renderer via IPC.

## 10. UX Desktop

Preservar o tema visual atual e as nove etapas. Adicionar capacidades nativas sem complicar o fluxo:

- menu Arquivo: Novo projeto, Importar ZIP, Exportar/Backup, Preferências, Sair;
- menu Editar: desfazer/refazer quando aplicável, copiar/colar;
- menu Exibir: zoom, tela cheia, recarregar somente em desenvolvimento;
- menu Ajuda: documentação, diagnóstico, logs e versão;
- arrastar e soltar imagens/áudios em áreas específicas;
- diálogos nativos para selecionar pasta/arquivo e salvar exportações;
- notificação do sistema quando render terminar (configurável);
- lembrar tamanho/posição da janela com validação para monitores disponíveis;
- autosave com estado visual (salvando/salvo/erro) e recuperação de rascunho.

Não adicionar publicação direta, teste A/B ou novas funções como se já estivessem implementadas; são roadmap separado.

## 11. Importação e exportação

- Preservar formato atual `projeto.json` e `schemaVersion`.
- Criar camada de migração de schema do pacote (`schemaVersion N → N+1`).
- Garantir que chaves de IA e dados secretos nunca entrem no ZIP.
- Manter preview antes da importação e sempre criar projeto novo, conforme comportamento documentado.
- Oferecer diálogo Save As para ZIP/MP4 e permitir escolher diretório de destino.
- Verificar integridade dos arquivos antes e depois de exportar.
- Adicionar testes de compatibilidade com ZIPs anteriores, incluindo pacotes sem `projeto.json`.

## 12. Instalação, atualização e distribuição

- Windows: instalador NSIS ou MSI, atalho, desinstalação sem apagar dados do usuário por padrão.
- macOS: `.dmg`/`.zip`, assinatura Developer ID e notarização quando for distribuir fora de desenvolvimento.
- Linux: AppImage e/ou `.deb`; testar dependências de sistema e fontes.
- Builds separados por arquitetura (x64/arm64) conforme suporte real.
- Auto-update opcional, com assinatura, canal stable/beta e opção de adiar.
- Não baixar/executar binários não verificados.
- Página Sobre: versão do app, Electron, Chromium, Node, versão de schema e FFmpeg.

## 13. Configuração e diagnóstico

Criar tela **Diagnóstico do sistema** com:

- banco acessível e versão de schema;
- diretórios de dados e espaço livre;
- permissão de leitura/escrita;
- FFmpeg encontrado, versão, codecs e filtros;
- fonte de legenda encontrada;
- configuração de cada provedor (somente status e chave mascarada);
- conectividade HTTPS com endpoint de teste sob ação do usuário;
- fila e jobs interrompidos;
- versão do aplicativo e logs exportáveis sem dados sensíveis.

## 14. Requisitos não funcionais

- UI responsiva e utilizável em telas a partir de 1280×720.
- Inicialização sem rede; recursos offline de projeto/edição continuam disponíveis.
- Rede necessária somente para chamadas de IA/serviços externos.
- Nenhum segredo no renderer.
- Sem perda de projeto em crash; autosave e backups.
- Import/export determinísticos e testados.
- Acessibilidade básica: teclado, foco visível, labels, contraste.
- Logs rotativos, sem conteúdo privado desnecessário.
- Tratamento de erros em português claro, mantendo detalhes técnicos em log local.
