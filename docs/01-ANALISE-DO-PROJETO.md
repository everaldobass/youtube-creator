# 01 — Análise do projeto original

## 1. Identificação e escopo

- Nome declarado no README: **YouStudio — Criador de Vídeos YouTube**.
- Repositório de origem: `https://github.com/everaldobass/youtube-creator`.
- Estrutura: monorepo pnpm.
- Linguagem predominante: TypeScript.
- Objetivo descrito: fluxo de criação de vídeos para YouTube, da ideia ao MP4 e ao pacote ZIP reimportável.
- Aplicação atual: web local, com frontend Next.js, API NestJS e persistência SQLite/Prisma.

## 2. Estrutura observada

```text
youtube-creator-main/
├── apps/
│   ├── api/                 # NestJS, Prisma, serviços e controladores
│   │   ├── prisma/          # schema, migrations, seed e DBs de backup
│   │   └── src/
│   │       ├── ai/          # integração IA, prompts, erros e fallback
│   │       ├── description/
│   │       ├── editorial/
│   │       ├── export/
│   │       ├── health/
│   │       ├── images/
│   │       ├── import/
│   │       ├── jobs/
│   │       ├── media/       # FFmpeg, legendas, câmera, narração, arquivos
│   │       ├── music/
│   │       ├── narration/
│   │       ├── prisma/
│   │       ├── projects/
│   │       ├── quality/
│   │       ├── scenes/
│   │       ├── settings/
│   │       ├── storage/
│   │       ├── tags/
│   │       ├── thumbnails/
│   │       └── visual/
│   └── web/                 # Next.js App Router, páginas e componentes React
│       ├── app/
│       ├── components/
│       └── lib/
├── packages/
│   └── shared/              # tipos, schemas Zod, constantes e regras comuns
├── storage/                 # armazenamento local versionado por chave
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## 3. Tecnologias e dependências identificadas

| Área | Implementação atual |
|---|---|
| Workspace | pnpm 9.12.0; Node >=20 |
| Frontend | Next.js 15, React 19, Tailwind CSS 3 |
| Componentes | Radix UI, componentes locais inspirados em shadcn/ui, lucide-react |
| Backend | NestJS 10, Express adapter |
| Validação | Zod; schemas compartilhados em `packages/shared` |
| ORM | Prisma 6 |
| Banco | SQLite no MVP; comentários no schema descrevem possível migração PostgreSQL/Supabase |
| Geração de mídia | FFmpeg chamado por `child_process.execFile` |
| ZIP | `archiver` para exportação; `yauzl` para leitura segura/importação |
| IA | Gemini principal; OpenAI, Anthropic e Groq como fallback de texto configurável; Fish Audio para TTS |
| Arquivos | driver local atrás de interface `StorageDriver` |

O `apps/api/src/main.ts` inicia a API HTTP, configura parser JSON de 45 MB, CORS, Swagger em `/docs` e porta configurável (padrão 3001). O frontend usa `NEXT_PUBLIC_API_URL`.

## 4. Fluxo funcional — nove etapas

As etapas documentadas no README e refletidas nas páginas do frontend são:

1. **Definições** — ideia, tema/contexto, público, formato longo ou Shorts, duração, idioma, voz e preferências de produção; salvamento automático.
2. **Títulos** — geração de dez alternativas com nota, edição e seleção.
3. **Roteiro** — roteiro em cenas; editar, adicionar, apagar, reordenar e regenerar cenas; descrição visual, duração, movimento sugerido, referências e revisão editorial; exportação Markdown e importação de roteiro manual.
4. **Narração** — Fish Audio TTS; voz configurada, velocidade 85–110%, dicionário de pronúncia, modo de narração natural, amostra, regeneração por cena, aprovação e versões de áudio.
5. **Imagens** — prompts por cena, estilo visual global, upload individual ou em lote por número da cena, exportação de prompts Markdown (completo e formato enxuto), verificação imagem × narração, mapas e linhas do tempo.
6. **Tags** — geração de 20–25 tags, edição manual e limite de 500 caracteres.
7. **Thumbnails** — quatro variações, 1280×720, texto de até dez palavras, edição, seleção, regeneração e exportação de prompts.
8. **Descrição** — gancho, resumo, capítulos aproximadamente a cada três minutos, chamada para inscrição e hashtags.
9. **Vídeo** — prévia, movimento de câmera/Ken Burns, legendas queimadas sincronizadas, música, análise de áudio, checklist final, render MP4 H.264/AAC, ZIP reimportável.

### 4.1 Regras e comportamentos relevantes

- Idiomas suportados pelo projeto: `pt-BR` e `en`.
- Formatos: `longo` e `shorts`.
- Limites em `packages/shared/src/index.ts`: longo até 30 min, cenas planejadas de 18–25 s, 1920×1080, 16:9; Shorts até 3 min, cenas de 3–8 s, 1080×1920, 9:16.
- Movimentos de câmera: nenhum, zoom in/out, panorâmicas, rotação, tridimensional e alternado.
- Legendas: baixo/meio/topo, normal/negrito/itálico, família de fonte, tamanho 60–160%, cor de destaque.
- Música: upload ou biblioteca local, volume, ducking e créditos.
- Revisão editorial: aprovado/ressalvas/correção; problemas tipados e com confiança; aceite/rejeição individual.
- Jobs: fila em memória com no máximo dois trabalhos simultâneos; estado persistido na tabela `Job`; tarefas em execução ao reiniciar API são marcadas como erro/interrompidas.
- Importação ZIP: primeiro preview, depois confirmação; sempre cria novo projeto; nomes de arquivos internos não são confiados; arquivos recebem novas chaves; pacote antigo sem `projeto.json` tem recuperação limitada.

## 5. Telas e componentes do frontend

Páginas observadas em `apps/web/app`:

- `/` — lista/início dos projetos.
- `/configuracoes` — configurações de provedores de IA.
- `/projetos/[id]` — visão/resumo do projeto.
- `/projetos/[id]/definicoes`
- `/projetos/[id]/titulos`
- `/projetos/[id]/roteiro`
- `/projetos/[id]/narracao`
- `/projetos/[id]/imagens`
- `/projetos/[id]/tags`
- `/projetos/[id]/thumbnails`
- `/projetos/[id]/descricao`
- `/projetos/[id]/video`
- rota dinâmica `/projetos/[id]/[etapa]` e layout de projeto.

Componentes importantes incluem `projects-grid`, `project-nav`, `definicoes-form`, `titulos-view`, `roteiro-view`, `narracao-view`, `imagens-view`, `tags-view`, `thumbnails-view`, `descricao-view`, `video-view`, `preview-player`, `music-card`, `legendas-card`, `efeito-camera-card`, `visual-assets-card`, `qualidade-card`, `import-project` e `configuracoes-ia`.

A camada `apps/web/lib` possui clientes de API, polling de jobs, funções de câmera/legendas e utilitários. Ao migrar, identificar e substituir chamadas Next server actions e chamadas diretas à API por uma camada de aplicação Desktop tipada.

## 6. Domínio e persistência

O Prisma schema contém os modelos:

- `User` — usuário local único no MVP.
- `Project` — definições, preferências, etapa atual, música, legendas, estilo visual, estado editorial e relações.
- `Title` — alternativas de título e seleção.
- `Scene` — roteiro, duração, descrição/prompt visual, imagem, áudio, estados e versão de mídia.
- `SceneAudio` — versões de áudio por cena e versão atual.
- `EditorialReview` e `EditorialIssue` — revisão e apontamentos editoriais.
- `VisualAsset` — mapa histórico/linha do tempo vinculados opcionalmente a cena.
- `Tag`, `Thumbnail`, `Chapter`.
- `Job` — fila/estado/tentativas/erro.
- `Export` — estado e caminho de exportação.
- `Setting` — configuração de IA, incluindo chaves, armazenadas atualmente em texto no banco.

Relacionamentos principais: projeto possui cenas, títulos, tags, thumbnails, capítulos, jobs, exports, revisões, problemas editoriais e elementos visuais. Cenas possuem versões de áudio. As relações dependentes usam `onDelete: Cascade` em boa parte do schema.

**Decisão Desktop:** manter os IDs, nomes de campos e semântica de negócio sempre que possível. Planejar migrações Prisma versionadas. Banco e arquivos devem ficar no diretório de dados do usuário do Electron, nunca dentro do diretório de instalação do aplicativo.

## 7. API HTTP atual — inventário por domínio

O código define os seguintes controladores/rotas (parâmetros abreviados):

| Domínio | Rotas observadas |
|---|---|
| Saúde | `GET /health` |
| Projetos | `GET/POST /projects`, `GET/PATCH/DELETE /projects/:id`, `POST /projects/:id/advance`, `POST /projects/:id/duplicate` |
| Títulos | `GET /projects/:id/titles`, `POST /projects/:id/titles/generate`, `PATCH /titles/:titleId`, `POST /projects/:id/titles/use-ideia`, `POST /projects/:id/titles/:titleId/select` |
| Cenas/roteiro | `GET /projects/:id/scenes`, `POST /projects/:id/script/generate`, `GET /projects/:id/script.md`, `GET /projects/:id/script/prompt`, `POST /projects/:id/script/import`, `POST /projects/:id/scenes`, `POST /projects/:id/scenes/reorder`, `PATCH/DELETE /scenes/:sceneId`, `POST /scenes/:sceneId/regenerate` |
| Narração | `GET /projects/:id/narration`, `POST /projects/:id/narration/generate`, `POST /projects/:id/narration/approve`, `POST /projects/:id/narration/sample`, `POST /scenes/:sceneId/narration`, `POST /scenes/:sceneId/narration/approve`, `GET /scenes/:sceneId/audio`, rotas de versões e seleção de versão |
| Imagens | `GET /projects/:id/images`, rotas de prompts Markdown, verificação, estilo, geração/aprovação, upload/consulta por cena |
| Tags | `GET/PUT /projects/:id/tags`, `POST /projects/:id/tags/generate` |
| Thumbnails | listagem, geração, edição, seleção, regeneração, upload e consulta de imagem |
| Descrição | `GET/PUT /projects/:id/description`, `POST /projects/:id/description/generate` |
| Editorial | `GET /projects/:id/editorial`, `POST /projects/:id/editorial/review`, aceitar/rejeitar issue |
| Visual | listagem/criação/edição/regeneração/upload/remoção e imagem de visual asset |
| Música | biblioteca, upload, selecionar, editar configuração, remover e servir áudio |
| Qualidade | análise de áudio, preview de mixagem, legibilidade de legendas e checklist final |
| Jobs | listar jobs do projeto e tentar novamente job |
| Exportação | status, `POST /projects/:id/render`, download MP4 e ZIP |
| Importação | `POST /projects/import/preview`, `POST /projects/import` |
| Configurações IA | obter, atualizar provedor e testar provedor |

A tabela é um inventário dos decorators encontrados nos controllers; confirmar DTOs, códigos HTTP, payloads e respostas lendo os métodos antes de implementar o novo contrato.

## 8. IA e integrações externas

### 8.1 Provedores de texto

`AiService` tem Gemini como caminho principal. O código também implementa chamadas para OpenAI, Anthropic e Groq, com fallback de texto quando credenciais/modelos estão configurados no ambiente. A tela de configurações usa a lista de provedores em `packages/shared`. A chave de IA não deve ser enviada ao renderer.

### 8.2 Imagens

A geração de imagens usa Gemini API/modelo de imagem. O README alerta que modelos Imagen não são compatíveis com o endpoint `generateContent` usado pelo projeto e que geração de imagem pode exigir billing.

### 8.3 Narração

Fish Audio TTS usa `FISH_API_KEY`, `FISH_VOICE_ID`, `FISH_MODEL_TTS`. A configuração de voz está descrita como uma voz fixa por ambiente; a opção de naturalidade usa marcações específicas `[calm]`/`[break]` no fluxo S2.

### 8.4 Dependências locais

- FFmpeg 5+ para render, recorte, áudio, legendas, filtros e análise.
- Fonte Noto Sans (normal/negrito/itálico) para renderização de legendas com libass.
- Biblioteca de músicas em `storage/musicas` ou `MUSIC_LIBRARY_DIR`.

Não assumir que binários e fontes estarão instalados no computador do usuário Desktop. A nova aplicação precisa verificar dependências, oferecer diagnóstico e definir estratégia de empacotamento/licenciamento.

## 9. Formato de exportação e importação

O README documenta ZIP contendo assets de produção (imagens, áudios, versões, elementos visuais, legendas, tempos, música, thumbnails, título, tags e descrição) e `projeto.json` com `schemaVersion`, `app`, definições, títulos, roteiro, revisão editorial, fontes, tags, capítulos, thumbnails, elementos visuais e metadados musicais. Chaves de API e tabela `Setting` não devem ser exportadas.

O importador oferece preview antes de gravar, cria sempre um novo projeto, reescreve chaves de armazenamento e recalcula status/etapa a partir dos arquivos existentes. ZIPs antigos sem `projeto.json` têm compatibilidade parcial.

**Requisito:** manter compatibilidade retroativa com os ZIPs já criados. Criar testes com amostras antigas e novas antes de alterar o formato.

## 10. Pontos de atenção e limitações declaradas no README

1. Sem login; usuário local único.
2. Alterar título/roteiro não marca tags, thumbnails e descrição como desatualizados (narração e imagens são marcadas).
3. Alterar câmera, legendas ou música não sinaliza MP4 desatualizado; usuário precisa renderizar novamente.
4. Render MP4 ocorre em um único processo, sem renderização em partes; vídeos longos usam memória e levam minutos.
5. Importação não restaura MP4 pronto nem fila de jobs; render precisa ser refeito e jobs são recriados conforme uso.
6. Biblioteca de música é local; ao migrar para storage remoto, faixas precisam de upload.
7. Biblioteca de Áudio do YouTube não tem API pública integrada; faixa é adicionada manualmente.
8. Uma única voz Fish Audio configurada no ambiente.
9. Texto em thumbnails geradas por imagem pode sair incorreto.
10. Revisão editorial não é auditoria bibliográfica automática; fontes precisam ser conferidas.
11. Preview de mixagem cobre primeiros 60 segundos.
12. Teste A/B real de CTR e publicação direta no YouTube não estão implementados.

Essas limitações devem ser explicitadas na versão Desktop; melhorias podem ser planejadas sem alterar silenciosamente o comportamento atual.

## 11. Riscos técnicos identificados na migração

- **Fila em memória:** `JobsService` mantém a fila em memória. Persistência de status não significa que a fila sobreviva a encerramento abrupto. Implementar recuperação/retomada e cancelamento.
- **Segredos:** tabela `Setting` guarda chaves em texto. Para Desktop, migrar chaves para Electron `safeStorage` (ou cofre do SO), guardar apenas referência/identificador no SQLite e nunca expor segredo em IPC/log/export.
- **FFmpeg:** chamadas usam executável `ffmpeg` do PATH. Empacotamento deve resolver caminho de binário compatível e validar codecs/filtros/fonts.
- **Paths:** diretórios atuais relativos ao repositório (`../../storage`) não servem para produção instalada. Migrar para `app.getPath('userData')` e resolver paths por serviço.
- **Uploads grandes:** API permite JSON até 45 MB e uploads codificados em base64. No Desktop, preferir IPC com file paths validados/streaming ou canais binários; evitar cópias base64 enormes.
- **Next.js:** server actions, rotas App Router e API client pressupõem runtime web. Reescrever para React + Vite ou provar compatibilidade de Next standalone empacotado. Recomendação: React + Vite para renderer estático.
- **Segurança de importação:** manter validação ZIP contra path traversal, symlink, arquivos excessivos, expansão desproporcional, nomes perigosos e MIME inconsistente.
- **Processos pesados:** render e TTS não podem bloquear a UI. Usar worker/utility process e progresso/eventos.
- **Porta local:** se a API Nest continuar HTTP, bind apenas `127.0.0.1`, usar porta dinâmica, token aleatório por sessão e não abrir CORS amplo.
- **Banco SQLite:** cuidar de WAL, cópia de segurança, migrações, encerramento gracioso e recuperação após crash.

## 12. O que não foi verificado

- Build real, execução ponta a ponta e compatibilidade de FFmpeg em Windows/macOS/Linux.
- Cotas atuais, disponibilidade e termos de APIs de terceiros.
- Segurança por auditoria formal ou análise de dependências.
- Todos os detalhes de payload de cada endpoint.
- Testes unitários/integração abrangentes: no snapshot aparecem scripts `smoke` pontuais, mas a existência/execução de uma suíte completa não foi validada.

## 13. Recomendação de produto

Criar **YouStudio Desktop**, mantendo o fluxo de nove etapas e o formato ZIP atual. Fazer a migração incremental: primeiro preservar o domínio, schemas e serviços; depois trocar o frontend Next por renderer React/Vite; por fim empacotar o backend e FFmpeg de forma segura. Não reescrever prompts nem regras de negócio sem teste de equivalência.
