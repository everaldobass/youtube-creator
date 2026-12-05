# Auditoria técnica — YouStudio

Registro dos problemas encontrados na auditoria do projeto, da correção aplicada e do que ainda
depende de infraestrutura externa. As referências de linha são aproximadas e mudam com o tempo.

## 1. Segurança e autenticação

| # | Problema encontrado | Correção aplicada |
| :-- | :-- | :-- |
| 1.1 | Nenhuma autenticação; a API servia todos os projetos do "usuário local" (`localUserId` fixo). | Cadastro, login, logout, recuperação de senha e sessões opacas. `SessionMiddleware` resolve o usuário (cookie `ytc_sessao` ou `Bearer`) e o contexto via `AsyncLocalStorage`. |
| 1.2 | Services não recebiam identidade; não havia checagem de dono. | `ProjectsService.get()` filtra por `userId` (sessão atual) e todos os módulos passam por ele. `PrismaService.usuarioAtualId()` substituiu `localUserId()`. |
| 1.3 | Senhas/segredos em texto puro no banco. | `scrypt` com salt (senha) e AES-256-GCM com `SETTINGS_SECRET` (chaves de IA). Sessões guardam só SHA-256 do token. |
| 1.4 | Chaves de IA devolvidas quase completas? Resumo expunha 4+4 caracteres. | Máscara total do prefixo: `••••` + 4 últimos; o valor completo nunca sai do backend. |
| 1.5 | Chave Gemini enviada na URL (`?key=`), aparecendo em logs/proxies. | Cabeçalho `x-goog-api-key` nos testes de conexão e nas chamadas de geração. |
| 1.6 | Swagger exposto em produção; sem headers de segurança; CORS sem `credentials`. | Swagger só fora de produção, headers CSP/nosniff/frame-deny/HSTS e CORS restrito a `WEB_ORIGIN` com `credentials: true`. |
| 1.7 | Sem limite de tentativas de login/cadastro. | `RateLimitGuard` (300/min por IP+rota) e limites específicos em `/auth/login`, `/auth/register`, `/auth/forgot-password`. |
| 1.8 | Erros internos devolviam stack/SQL/FFmpeg ao cliente. | `AllExceptionsFilter`: loga o detalhe e devolve 500 genérico. |
| 1.9 | Rotas de configuração de IA abertas a qualquer usuário. | Leitura autenticada; `PUT` e `POST /testar` restritos a administradores. |

## 2. Narração

| # | Problema | Correção |
| :-- | :-- | :-- |
| 2.1 | `narracaoNatural` fixado em `true` em `response()`, na geração da cena e na amostra. | Os três pontos leem `project.narracaoNatural`. |
| 2.2 | `textoParaNarracao` sempre injetava `[calm]`/`[break]`. | Marcas só entram quando `natural` é `true`; a amostra e a narração usam a mesma configuração. |
| 2.3 | Velocidade era ignorada quando a narração natural estava desligada. | `prosody.speed` é sempre enviado (faixa 0,7–1,3); `natural` controla só as pausas. |
| 2.4 | Normalização de números/datas aplicada a qualquer idioma. | `textoFalado(texto, idioma)` só normaliza em `pt-BR`. |
| 2.5 | Pronúncia podia substituir partes de palavras. | Regex com limites de palavra (`\p{L}`/`\p{N}`). |

## 3. Fila e jobs

| # | Problema | Correção |
| :-- | :-- | :-- |
| 3.1 | Jobs perdidos em restart; `Export` podia ficar eternamente em "executando". | `onModuleInit` reenfileira ativos, marca os que estouraram tentativas como erro e reconcilia `Export` órfão. |
| 3.2 | Sem retry/backoff; sem progresso. | `tentativas`/`maxTentativas`, backoff exponencial (até 30 s), `progresso` e `etapa` persistidos no `Job`. |
| 3.3 | Jobs órfãos de cenas/thumbnails/exports apagados. | `limparOrfaos()` remove no boot. |
| 3.4 | Job executava sem usuário; `projects.get()` falharia. | Contexto do dono do projeto injetado em `executarComUsuario`; projeto apagado cancela o job. |
| 3.5 | `POST /jobs/:jobId/retry` sem validação de dono. | O controller valida o projeto do job. |
| 3.6 | Progresso do render só em memória. | `Export.progresso`/`etapa` atualizados no banco a cada etapa; a tela vê após recarregar. |
| 3.7 | Fila em memória sem concorrência por tipo. | Pool com limite por tipo (render = 1) e `JOBS_SIMULTANEOS`. |

## 4. FFmpeg e renderização

| # | Problema | Correção |
| :-- | :-- | :-- |
| 4.1 | `execFile` sem timeout: um FFmpeg travado bloqueava a vaga para sempre. | Timeout padrão (`FFMPEG_TIMEOUT_MS`) e timeout proporcional à duração do projeto/cena. |
| 4.2 | Sem `-nostdin`; threads ilimitadas. | `-nostdin`, `FFMPEG_THREADS` opcional, `SIGKILL` no timeout. |
| 4.3 | Temporários de execuções mortas acumulavam. | `onModuleInit` limpa `ytc-*` em `FFMPEG_TMP_DIR`. |
| 4.4 | Fade aplicado depois do `amix`, cortando o início/fim da narração. | Fade só na música; `alimiter` evita clipping na soma voz+música. |
| 4.5 | MP4 final carregado inteiro em memória. | `StorageDriver.putArquivo` copia do disco para o storage; entrega por streaming. |
| 4.6 | Download de MP4 sem Range. | `Accept-Ranges`, `206 Partial Content` e stream a partir do byte pedido. |
| 4.7 | ZIP podia terminar 200 truncado. | `res.destroy()` no erro do arquivo; `abort()` quando o cliente fecha. |

## 5. Importação e armazenamento

| # | Problema | Correção |
| :-- | :-- | :-- |
| 5.1 | ZIP com `__MACOSX`, `.DS_Store` ou `Thumbs.db` era rejeitado. | Lixo de SO é ignorado. |
| 5.2 | Entradas duplicadas passavam. | Nome repetido gera `ZipInvalidoError`. |
| 5.3 | Mesmo arquivo usado por duas cenas: só a última cópia era gravada. | `Map<nome, destinos[]>` grava em todas as chaves. |
| 5.4 | Escrita não atômica podia deixar arquivo parcial. | `LocalStorageDriver.put` grava em `.tmp` e renomeia. |
| 5.5 | Path traversal nos nomes. | `pathFor` valida o caminho resolvido contra a raiz; `validarCaminhoZip` rejeita `..`, absolutos e NUL. |

## 6. Contratos compartilhados

- `sugestaoCamera` virou enum dos efeitos suportados (antes string livre, que quebrava o render).
- `legendaFonte` com allowlist de caracteres (evita injeção no bloco `Style` do ASS).
- `audioDuracaoMs`/`duracaoMs` com teto de 10 minutos; `versaoMidia` com teto.
- `updateTitleSchema` usa `MAX_TITULO` (70), igual ao prompt e ao corte da geração.
- `JobDto` ganhou `progresso`, `etapa`, `tentativas`, `maxTentativas`, `createdAt`, `updatedAt`.
- `ExportResponse.mp4` ganhou `progresso` e `etapa`.

## 7. Frontend

- Páginas de login, cadastro, recuperação e redefinição de senha.
- `middleware.ts` protege rotas e redireciona sessão expirada para `/login?destino=...`.
- `lib/api.ts` encaminha o cookie no SSR; `client-api.ts` usa `credentials: 'include'` e trata 401.
- Header com usuário, papel (admin) e logout; tela de configurações em modo leitura para não-admin.
- Título da etapa 2 e README alinhados em 5 alternativas.

## 8. Banco de dados

- `Session`, `PasswordReset` (token só em hash, expiração, uso único).
- `User.senhaHash`, `papel`, `ativo`, `updatedAt`.
- `Job.progresso`, `etapa`, `maxTentativas`, índice `[status, createdAt]`.
- `Export.progresso`, `etapa`, `erro`, `updatedAt`, índice `[status]`.
- `Setting.criptografado` para diferenciar valores em claro (legado) de cifrados.
- Migration `20261130010233_auth_sessoes_progresso` aplicada; `INSERT` de `updatedAt` corrigido para
  `CURRENT_TIMESTAMP`.
- `.gitignore` passou a ignorar `*.db-*` e `*.db.*` (backups do SQLite).

## 9. Pendências que exigem infraestrutura

1. **BullMQ/Redis:** `pnpm add` está bloqueado neste ambiente (store pertence a `root`). A fila atual
   é persistente e recupera no boot, mas não coordena réplicas. Trocar o pool por BullMQ mantendo
   `enqueue/listar/retry/progresso` é o próximo passo.
2. **Postgres/Supabase:** schema compatível, mas sem credenciais para migrar e validar dados reais.
   O driver de Storage Supabase foi implementado via REST e precisa ser exercitado num bucket privado.
3. **E-mail transacional:** recuperação de senha funciona no backend; falta o provedor de envio.
4. **Testes de integração/E2E:** a base unitária está em `apps/api/test` (`node:test`); E2E de
   navegador precisa de Playwright e de uma instância com banco de teste.
5. **Auditoria visual página a página:** revisão manual pendente; nenhuma alteração estética foi
   feita para não desviar da identidade "Studio Red Stream".
