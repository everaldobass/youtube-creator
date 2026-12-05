# Implementação — o que mudou e como operar

Documento de apoio ao `docs/AUDITORIA.md`: descreve as decisões, os arquivos tocados e o passo a
passo de operação (dev, migração, deploy, testes e rollback).

## 1. Decisões de arquitetura

### 1.1 Autenticação própria, sem dependências novas

O ambiente não permitia instalar pacotes (`pnpm` falhava ao escrever no store de `root`). Por isso a
autenticação foi construída só com `node:crypto`:

- **Senha:** `scrypt` com `N=16384, r=8, p=1`, salt de 16 bytes; formato
  `scrypt$N$r$p$salt$hash` (permite evoluir parâmetros sem quebrar hashes antigos).
- **Sessão:** token aleatório de 32 bytes (`base64url`). O banco recebe apenas `sha256(token)`;
  o token em claro existe só no cookie do navegador.
- **Cookie:** `ytc_sessao`, `httpOnly`, `SameSite=Lax`, `Secure` em produção, `path=/`,
  `SESSION_DIAS` dias. Em subdomínios, defina `COOKIE_DOMAIN`.
- **Reset de senha:** token de 32 bytes, guardado em hash, validade de 30 minutos, uso único;
  ao redefinir, todas as sessões do usuário são revogadas.

### 1.2 Identidade por requisição com `AsyncLocalStorage`

Repassar `userId` por todas as assinaturas quebraria dezenas de chamadas. Em vez disso,
`SessionMiddleware` resolve o usuário e executa o restante da requisição em
`executarComUsuario(usuario, () => next())`. `ProjectsService.get()` e os services que dependem dele
continuam com a mesma assinatura, mas agora validam o dono real.

Jobs de background não têm requisição: `JobsService.executar` busca o dono do projeto e injeta o
mesmo contexto antes de chamar o handler.

### 1.3 Primeiro usuário herda o MVP

O MVP antigo tinha um único usuário (`local@youtube-creator.app`) com todos os projetos. No primeiro
cadastro, se esse usuário existe, não tem senha e é o único do banco, ele é **renomeado** para o
e-mail/nome informados, recebe a senha e vira `admin`. Assim os projetos existentes não se perdem e o
primeiro dono administra as configurações de IA. `prisma/seed.ts` cria esse usuário legado (ou um
admin explícito com `ADMIN_EMAIL`/`ADMIN_PASSWORD`).

### 1.4 Segredos em repouso

Chaves salvas pela tela de configurações passam por AES-256-GCM (`SETTINGS_SECRET` como chave mestra
via SHA-256). O formato gravado é `v1:iv:tag:dados` em base64. Valores antigos em claro continuam
legíveis (`criptografado = false`). Sem `SETTINGS_SECRET`, a API grava em claro e avisa no log.

## 2. Fila de jobs

`JobsService` mantém a interface pública estável (`enqueue`, `listar`, `retry`, `progresso`) e:

- persiste cada job em `Job` (status, tentativas, `maxTentativas`, `progresso`, `etapa`);
- agrupa por tipo e limita concorrência (`render` sempre 1, demais `JOBS_SIMULTANEOS`);
- reenfileira jobs ativos no boot e marca como erro os que estouraram tentativas;
- reconcilia `Export` órfão (`fila`/`executando` → `erro`) no boot;
- remove jobs cujo alvo foi apagado;
- poda histórico por alvo (20 registros);
- aplica backoff exponencial (1 s, 2 s, 4 s… até 30 s).

A entrega em progresso é lida do banco, então recarregar a página (ou outro dispositivo) mostra o
mesmo estado. Limitação: coordenação de uma instância só — a troca por BullMQ é o próximo passo.

## 3. Arquivos criados

| Arquivo | Papel |
| :-- | :-- |
| `apps/api/src/auth/senha.ts` | hash/verificação de senha e de token |
| `apps/api/src/auth/request-context.ts` | `AsyncLocalStorage`, `exigirUsuario`, `exigirAdmin` |
| `apps/api/src/auth/auth.service.ts` | cadastro, login, sessão, reset, perfil |
| `apps/api/src/auth/auth.controller.ts` | rotas `/auth/*` e cookie de sessão |
| `apps/api/src/auth/session.middleware.ts` | resolve token do cookie/Bearer |
| `apps/api/src/auth/auth.guard.ts` | guard global (público/admin) |
| `apps/api/src/auth/decorators.ts` | `@Publico`, `@SomenteAdmin`, `@Limite` |
| `apps/api/src/auth/auth.module.ts` | registra middleware e guards |
| `apps/api/src/common/rate-limit.guard.ts` | limite por IP+rota |
| `apps/api/src/common/cripto.ts` | AES-256-GCM para segredos |
| `apps/api/src/common/all-exceptions.filter.ts` | 500 sem detalhe técnico |
| `apps/api/src/common/security-headers.ts` | headers equivalentes ao helmet |
| `apps/api/src/storage/supabase-storage.driver.ts` | Storage Supabase via REST |
| `apps/api/prisma/seed.ts` | admin explícito ou usuário legado |
| `apps/api/test/*.test.mjs` | testes unitários (`node:test`) |
| `apps/web/middleware.ts` | proteção de rotas |
| `apps/web/components/auth-form.tsx` | formulário de login/cadastro/reset |
| `apps/web/app/{login,cadastro,recuperar-senha,redefinir-senha}/page.tsx` | páginas de conta |
| `docs/AUDITORIA.md`, `docs/IMPLEMENTACAO.md` | este registro |

## 4. Arquivos relevantes alterados

- `apps/api/prisma/schema.prisma` + migration `20261130010233_auth_sessoes_progresso`.
- `apps/api/src/app.module.ts` / `main.ts`: módulo de auth, filtro global, headers, CORS, Swagger
  condicional e `HOST`.
- `apps/api/src/projects/projects.service.ts` / `prisma/prisma.service.ts`: dono por sessão.
- `apps/api/src/jobs/*`: contexto de usuário, retry, progresso, reconciliação.
- `apps/api/src/export/*`: progresso persistido, streaming com Range, `putArquivo`, timeouts.
- `apps/api/src/media/ffmpeg.service.ts`: timeout, `-nostdin`, threads, limpeza de temporários.
- `apps/api/src/media/narracao.ts` + `narration/*` + `ai/ai.service.ts`: naturalidade e velocidade.
- `apps/api/src/settings/*`: admin, máscara de chave, criptografia, chave Gemini no header.
- `apps/api/src/storage/*`: `criarLeitura`, `tamanho`, `putArquivo`, escrita atômica, driver Supabase.
- `apps/api/src/import/*`: lixo de SO, duplicatas, múltiplos destinos por arquivo.
- `packages/shared/src/index.ts`: contratos de auth, progresso e validações.
- `apps/web/lib/api.ts`, `client-api.ts`, `app/actions.ts`, `site-header.tsx`, `layout.tsx`:
  cookie no SSR, `credentials`, logout e menu de usuário.
- `README.md`, `.env.example`, `.gitignore`.

## 5. Como rodar

```bash
pnpm install
cp .env.example apps/api/.env
# edite: GEMINI_*, FISH_*, SETTINGS_SECRET (>=16 caracteres)
echo 'NEXT_PUBLIC_API_URL=http://localhost:3001' > apps/web/.env.local
pnpm db:migrate
pnpm db:seed
pnpm dev
```

1. Abra `http://localhost:3000/cadastro` e crie a conta do administrador.
2. Os projetos anteriores aparecem na conta nova.
3. `http://localhost:3000/configuracoes` permite trocar chaves de IA (admin).
4. Usuários seguintes criam conta normalmente e veem só os próprios projetos.

## 6. Migração do banco

A migration `20261130010233_auth_sessoes_progresso`:

- adiciona `senhaHash`, `papel`, `ativo`, `updatedAt` em `User`;
- cria `Session` e `PasswordReset` (índices por `tokenHash`, `userId` e `expiraEm`);
- adiciona `progresso`, `etapa`, `maxTentativas` em `Job` + índice `[status, createdAt]`;
- adiciona `progresso`, `etapa`, `erro`, `updatedAt` em `Export` + índice `[status]`;
- adiciona `criptografado` em `Setting`.

Os `INSERT` gerados foram ajustados para `CURRENT_TIMESTAMP` (SQLite não aceita `DEFAULT` no meio do
`SELECT` como o Prisma gera). `prisma migrate status` fica "up to date" após aplicar.

Para Postgres: troque `provider` para `"postgresql"`, aponte `DATABASE_URL` e rode
`pnpm db:migrate` em um banco vazio (ou `prisma migrate deploy` em produção).

## 7. Operação e segurança

- **Produção:** defina `NODE_ENV=production`, `HOST=0.0.0.0`, `WEB_ORIGIN=https://app.exemplo.com`,
  `SETTINGS_SECRET`, `COOKIE_DOMAIN=.exemplo.com` (se usar subdomínios) e `SESSION_DIAS`.
- **Proxy reverso:** `app.set('trust proxy', 1)` já está ativo; mantenha `X-Forwarded-For`.
- **Backup:** copie o banco (SQLite ou Postgres) e o storage. No Supabase, use as políticas de
  backup do projeto e um bucket privado.
- **Rodar atrás de HTTPS:** o cookie só vira `Secure` em produção; sem HTTPS o login falha.
- **Segredos no repositório:** `.env` não é versionado; `*.db.bak*` passou a ser ignorado.

## 8. Testes

```bash
pnpm test        # apps/api/test — senha, cripto, narração, ZIP (node:test)
pnpm typecheck   # shared + api + web
cd apps/api && npx ts-node -P tsconfig.json src/import/import.smoke.ts   # precisa de banco/FFmpeg
```

Cobertura atual (unitária): hashing/verificação de senha e token, AES-GCM (roundtrip e adulteração),
marcações de narração natural, pronúncia, normalização pt-BR, path traversal no ZIP.

## 9. Rollback

1. Reverta o código para o commit anterior.
2. Restaure o backup do banco anterior à migration (SQLite: `dev.db`; Postgres: dump).
3. `prisma migrate resolve --rolled-back 20261130010233_auth_sessoes_progresso` se precisar
   reaplicar a migration em outro ambiente.
4. Os arquivos de storage não mudam de formato; nada precisa ser migrado.

## 10. Próximos passos recomendados

1. Trocar o pool em memória por BullMQ/Redis (interface já isolada em `JobsService`).
2. Conectar envio de e-mail real em `AuthService.esqueciSenha`.
3. Exercitar o driver Supabase em um bucket privado e validar URLs/limites.
4. E2E com Playwright: cadastro → projeto → títulos → roteiro → narração → imagens → render.
5. Auditoria visual/UX página a página com leitor de tela e navegação por teclado.
