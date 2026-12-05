# 03 — Plano de migração, testes e critérios de aceite

## Princípios

1. Preservar primeiro, melhorar depois.
2. Nenhuma tela pode ser considerada concluída se usar dados falsos no lugar de operação real.
3. Manter compatibilidade do banco e ZIP.
4. Implementar em fases pequenas, cada uma compilável e testável.
5. Não refatorar prompts e pipeline audiovisual ao mesmo tempo que a migração de UI.

## Fase 0 — Auditoria e baseline

- Instalar dependências em ambiente limpo.
- Executar typecheck, lint e builds atuais.
- Executar migrations e seed em banco descartável.
- Registrar todos os endpoints, payloads e DTOs.
- Criar capturas das telas atuais e fluxo manual de referência.
- Criar fixtures de projetos e ZIPs reais, incluindo pacote antigo.
- Registrar resultados e erros antes de alterar código.

**Aceite:** baseline documentado; falhas preexistentes separadas das falhas introduzidas na migração.

## Fase 1 — Shell Electron mínimo

- Criar Electron Main, Preload e React/Vite Renderer.
- Configurar context isolation, sandbox, nodeIntegration false, CSP e IPC allowlist.
- Criar janela, menus, ícone, About e lifecycle.
- Criar pipeline de build/dev e instalador de desenvolvimento.

**Aceite:** app abre em Windows/macOS/Linux (ou matriz inicial acordada), renderer não tem acesso Node e IPC tipado funciona.

## Fase 2 — Backend local e dados

- Iniciar NestJS local a partir do Electron.
- Bind 127.0.0.1 em porta dinâmica e autenticação por token efêmero.
- Adaptar `DATABASE_URL` para `userData`.
- Adaptar storage para paths absolutos em `userData`.
- Encerrar backend com graceful shutdown.
- Criar migração/importação de dados do app web.

**Aceite:** criar/editar/apagar/duplicar projeto; dados persistem após reiniciar; backend não fica exposto na rede local; importação de banco anterior faz backup.

## Fase 3 — Renderer e navegação

- Migrar páginas Next para React Router.
- Migrar layouts, estilos, componentes e estados.
- Substituir server actions/API client por API tipada no renderer → preload → Main → backend.
- Migrar polling de jobs e tratamento de erros.

**Aceite:** as nove rotas existem e os fluxos básicos operam com banco real; tema visual e navegação são preservados.

> **Estado (29/11/2026):** fatias verticais concluídas e verificadas no build empacotado — Definições + Títulos + Configurações (prova 9), Roteiro + revisão editorial (prova 10), Narração + versões de áudio (prova 11), Imagens + storyboard (prova 12), Tags + SEO (prova 13), Thumbnails + testes A/B de CTR (prova 14), Descrição + capítulos + SEO (prova 15) e Vídeo final + publicação (prova 16). A geração de roteiro pela **IA real** foi executada com chave no cofre (`safeStorage`): job com progresso visível, fases reais e cenas persistidas. A narração foi gerada de verdade pelo **Fish Audio** (mesma política de cofre): o WAV existe no storage e é servido pelo protocolo `youstudio-media://`, com versões, aprovação e avanço de etapa conferidos no banco. A etapa 5 tem o fluxo **decidido para o Desktop**: a imagem é criada **fora** do app (Google Flow/Nano Banana) e **enviada** para a cena pelo diálogo nativo do sistema — o upload individual e em lote, o export dos prompts com URLs reescritas, a miniatura pelo protocolo local e o gate de avanço foram provados com um PNG real. Na etapa 6, as tags foram **geradas de verdade** (22 tags com a chave no cofre) e o caminho sem IA (digitar e salvar) também é verificado, com o limite de 500 caracteres respeitado. Na etapa 7, o **mesmo fluxo das imagens** vale para as thumbnails — e a etapa funciona **sem chave de IA**: as quatro variações são criadas à mão (`POST /projects/:id/thumbnails/manual`), o texto da arte é digitado no app (autosave no blur), a imagem gerada fora é enviada pelo diálogo nativo, a escolha e o download foram provados. Na etapa 8, a descrição é escrita à mão ou gerada pela IA, e os capítulos **existem sem chave** (`POST /projects/:id/description/chapters`: os tempos vêm da linha do tempo real e o título, da narração da cena). Na etapa 9, a prévia, o movimento de câmera, as legendas, a música (upload pelo diálogo nativo, biblioteca, volume, ducking e crédito), a revisão final e a análise de áudio foram portados; com narração e imagem em todas as cenas, o **MP4 real** foi montado (H.264 + AAC, com a música mixada e as legendas queimadas) e baixado pelo Main, junto com o ZIP do projeto — o binário vai direto do stream para o disco. Sem narração, a etapa avisa **quais cenas** faltam e o botão de montar fica travado.

## Fase 4 — Pipeline de IA

- Migrar tela de configurações e armazenamento seguro de chaves.
- Testar Gemini, fallback OpenAI/Anthropic/Groq e Fish Audio.
- Testar títulos, roteiro, revisão editorial, tags, thumbnails, descrição, geração de imagem e TTS.
- Adicionar timeout, retry, cancelamento e mensagens claras.

**Aceite:** cada função retorna resultado real, salva no banco e não revela chave em renderer/log/export.

## Fase 5 — Mídia e arquivos

- Empacotar/descobrir FFmpeg e fontes.
- Migrar uploads, música, player, imagens, versões de áudio e elementos visuais.
- Implementar render em worker/processo auxiliar com progresso/cancelamento.
- Testar legendas, Ken Burns, mixagem, análise LUFS/true peak, MP4 e ZIP.

**Aceite:** produzir MP4 real com áudio/vídeo corretos e reimportar o ZIP em outra instalação de teste.

## Fase 6 — Resiliência e distribuição

- Recuperar jobs após crash.
- Backup/restore, diagnóstico e logs redigidos.
- Testar instaladores, upgrade, downgrade suportado, uninstall e dados persistentes.
- Assinatura/notarização conforme distribuição.

**Aceite:** pacote instalável, sem dependências de desenvolvimento, com caminhos e binários corretos.

## Matriz mínima de testes funcionais

| Área | Teste obrigatório |
|---|---|
| Projeto | criar, listar, editar, duplicar, apagar; reiniciar e verificar persistência |
| Etapas | navegar pelas nove etapas; salvar automaticamente; avançar e voltar |
| Títulos | gerar, editar, selecionar, usar ideia |
| Roteiro | gerar, importar Markdown, editar, adicionar, apagar, reordenar, regenerar cena |
| Editorial | executar revisão, aceitar/rejeitar issue, validar estados desatualizados |
| Narração | gerar amostra, gerar cena/todas, reproduzir, versionar, selecionar versão, aprovar |
| Imagens | prompts, exportar Markdown, upload individual/lote, verificar correspondência — **provado** (prova 12): upload por diálogo nativo, export com URLs reescritas, miniatura local e gate de avanço |
| Tags | gerar, editar, respeitar limite de 500 caracteres — **provado** (prova 13): geração real pela IA, edição manual, ordem e contador conferidos no banco, limite recusado antes de ir ao banco |
| Thumbnails | criar quatro, editar, selecionar, upload, baixar — **provado** (prova 14): as quatro variações criadas **sem IA**, o texto digitado salvo no blur e conferido no banco, a imagem enviada pelo diálogo nativo e servida pelo protocolo local (`200`, `image/jpeg`), a escolha e o download no disco, e o export dos prompts em Markdown |
| Descrição | gerar e editar; validar capítulos e hashtags — **provado** (prova 15): o texto escrito à mão salvo no blur e conferido no banco, os capítulos **sem IA** (tempos da linha do tempo real e títulos da narração da cena), a geração pela IA (falha honesta sem provedor, descrição real com chave) e o avanço para `video` |
| Vídeo | prévia, câmera, legendas, música, checklist, mixagem, render MP4 — **provado** (prova 16): a prévia com Ken Burns e legendas queimadas, os ajustes gravados no banco (câmera, legendas, tamanho, volume/ducking/crédito da música), a revisão final e a análise de áudio (LUFS/true peak), a montagem do MP4 real (H.264 + AAC, com a música mixada) e o download do MP4 e do ZIP pelo Main, direto para o disco |
| Jobs | concorrência, progresso, erro, retry, reinício abrupto e recuperação |
| ZIP | exportar, validar conteúdo, preview import, confirmar, reabrir projeto — **exportar** provado (prova 16: imagens, áudios, `legendas.srt`, `tempos.json`, música e `projeto.json`, sem chave de API); a **importação** continua fora do Desktop |
| Segurança | renderer sem Node; IPC inválido rejeitado; ZIP malicioso bloqueado; segredos mascarados |
| Instalação | instalar, atualizar, desinstalar sem apagar dados por padrão |

## Testes de regressão para preservar regras de negócio

- Schemas Zod em `packages/shared` continuam validando os mesmos campos e limites.
- Idioma `pt-BR`/`en` afeta todos os conteúdos conforme comportamento existente.
- Formatos longo/Shorts mantêm resoluções, proporções e faixas de duração.
- Alterações em roteiro invalidam áudio/imagem conforme regras atuais.
- Aprovação de cenas e versões de áudio continua funcionando.
- ZIP mantém `schemaVersion`, metadados e assets; não exporta `Setting`/segredos.
- Import preview não grava; confirmação cria novo ID e não sobrescreve projeto existente.
- FFmpeg usa os efeitos de câmera, legenda, música e parâmetros escolhidos no projeto.

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Migração Next para React quebra comportamento | migrar tela a tela; comparar com screenshots e fluxos reais |
| Electron expõe filesystem/segredos | preload mínimo, IPC allowlist, validação Zod, safeStorage |
| FFmpeg não funciona em todos os SO | matriz de binários, diagnóstico e teste de integração por plataforma |
| Banco antigo não abre | backup automático, migrations, ferramenta de migração e rollback |
| Jobs se perdem após crash | fila persistente com recuperação por tipo e testes de interrupção |
| ZIP malicioso | limites, validação de path, symlink, tamanho e conteúdo |
| Render congela UI | worker/processo auxiliar, IPC de progresso e cancelamento |
| Licenças de FFmpeg/fontes | revisão legal/técnica antes de incluir binários/arquivos |

## Definição de pronto (DoD)

Uma funcionalidade só está pronta quando:

- está conectada ao backend/banco real;
- tem validação de entrada e mensagens de erro;
- mantém os comportamentos do app web original;
- não expõe segredo nem caminho arbitrário;
- tem testes automatizados apropriados;
- funciona no build empacotado, não apenas em dev;
- atualiza a documentação e o changelog;
- foi testada com projeto de exemplo e persistência após reiniciar.
