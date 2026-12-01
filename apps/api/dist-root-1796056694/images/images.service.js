"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImagesService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const jobs_service_1 = require("../jobs/jobs.service");
const files_1 = require("../media/files");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const scenes_service_1 = require("../scenes/scenes.service");
const storage_service_1 = require("../storage/storage.service");
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const proporcaoDe = (p) => (p.formato === 'shorts' ? '9:16' : '16:9');
let ImagesService = class ImagesService {
    prisma;
    ai;
    jobs;
    projects;
    storage;
    /** Progresso da verificação em memória (some se a API reiniciar; o job também some). */
    verificacao = new Map();
    constructor(prisma, ai, jobs, projects, storage) {
        this.prisma = prisma;
        this.ai = ai;
        this.jobs = jobs;
        this.projects = projects;
        this.storage = storage;
    }
    onModuleInit() {
        this.jobs.register('imagem', (job) => this.gerarCena(job.alvoId));
        this.jobs.register('verificacao', (job) => this.verificarProjeto(job.projectId));
    }
    promptDa(project, scene) {
        return (0, prompts_1.promptImagem)({
            descricaoVisual: scene.descricaoVisual,
            textoNarrado: scene.textoNarrado,
            estiloVisual: project.estiloVisual,
            proporcao: proporcaoDe(project),
        });
    }
    async response(projectId) {
        const project = await this.projects.get(projectId);
        const rows = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        const progresso = this.verificacao.get(projectId);
        return {
            estiloVisual: project.estiloVisual,
            proporcao: proporcaoDe(project),
            scenes: rows.map((s) => ({ ...(0, scenes_service_1.toSceneDto)(s), promptImagem: this.promptDa(project, s) })),
            verificacaoProgresso: progresso && progresso.total > 0
                ? Math.min(100, Math.round((progresso.feitas / progresso.total) * 100))
                : null,
            jobs: [
                ...(await this.jobs.listar(projectId, ['imagem'])),
                ...(await this.jobs.listar(projectId, ['verificacao'])),
            ],
        };
    }
    /** Enfileira a conferência visual de todas as cenas (imagem × narração). */
    async verify(projectId) {
        await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({ where: { projectId } });
        if (!cenas.some((c) => c.imagemPath)) {
            throw new common_1.BadRequestException('Envie ou gere ao menos uma imagem antes de verificar.');
        }
        await this.jobs.enqueue(projectId, 'verificacao');
        return this.response(projectId);
    }
    /**
     * Executado pela fila: procura imagens repetidas (mesmo arquivo) e compara
     * cada imagem com a narração da cena usando o modelo com visão.
     */
    async verificarProjeto(projectId) {
        const project = await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        const comImagem = cenas.filter((c) => c.imagemPath);
        if (!comImagem.length)
            return;
        // 1) Imagens idênticas: sinal claro de cena repetida.
        const porHash = new Map();
        const dados = new Map();
        for (const c of comImagem) {
            const buf = await this.storage.get(c.imagemPath);
            dados.set(c.numero, buf);
            const hash = (0, crypto_1.createHash)('sha256').update(buf).digest('hex');
            const lista = porHash.get(hash) ?? [];
            lista.push({ numero: c.numero, hash });
            porHash.set(hash, lista);
        }
        const repetidas = new Map();
        for (const lista of porHash.values()) {
            if (lista.length < 2)
                continue;
            for (const item of lista) {
                repetidas.set(item.numero, lista.filter((l) => l.numero !== item.numero).map((l) => l.numero));
            }
        }
        // 2) Conferência visual, em lotes pequenos para não estourar a fila da IA.
        const alertas = new Map();
        const total = comImagem.length;
        this.verificacao.set(projectId, { feitas: 0, total });
        try {
            let feitas = 0;
            for (const c of comImagem) {
                const buf = dados.get(c.numero);
                const mime = files_1.EXT_PARA_MIME[(0, files_1.extDaChave)(c.imagemPath)] ?? 'image/png';
                const resultado = await this.ai.generateJsonWithImages((0, prompts_1.promptVerificacaoImagem)({
                    numero: c.numero,
                    textoNarrado: c.textoNarrado,
                    descricaoVisual: c.descricaoVisual,
                    estiloVisual: project.estiloVisual,
                }), prompts_1.verificacaoImagemGenSchema, [{ data: buf, mime }]);
                const partes = [];
                if (repetidas.has(c.numero)) {
                    partes.push(`Imagem idêntica à(s) cena(s) ${repetidas.get(c.numero).join(', ')}.`);
                }
                if (!resultado.corresponde || resultado.tipo !== 'ok') {
                    partes.push(`[${resultado.tipo}] ${resultado.motivo}${resultado.sugestao ? ` Sugestão: ${resultado.sugestao}` : ''}`);
                }
                if (partes.length)
                    alertas.set(c.numero, partes.join(' ').slice(0, 1000));
                feitas += 1;
                this.verificacao.set(projectId, { feitas, total });
            }
            await this.prisma.$transaction([
                this.prisma.scene.updateMany({ where: { projectId }, data: { alertaImagem: '' } }),
                ...[...alertas.entries()].map(([numero, alerta]) => this.prisma.scene.updateMany({
                    where: { projectId, numero },
                    data: { alertaImagem: alerta },
                })),
            ]);
        }
        finally {
            this.verificacao.delete(projectId);
        }
    }
    /**
     * Arquivo .md com o prompt de todas as imagens, na ordem das cenas, para
     * gerar no Google Flow/Nano Banana e salvar cada arquivo com o número da cena.
     * As imagens já geradas entram no documento como prévia (URL absoluta).
     */
    async promptsMarkdown(projectId, baseUrl = '') {
        const project = await this.projects.get(projectId);
        const rows = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        const titulo = project.tituloEscolhido.trim() || 'vídeo sem título';
        const base = titulo
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^\p{L}\p{N}]+/gu, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 60)
            .toLowerCase() || 'video';
        const linhas = [
            `# Prompts das imagens — ${titulo}`,
            '',
            `- **Proporção:** ${proporcaoDe(project)}`,
            `- **Cenas:** ${rows.length}`,
            `- **Estilo visual:** ${project.estiloVisual || 'não definido'}`,
            '',
            '## Como usar no Google Flow / Nano Banana',
            '',
            '1. Gere uma imagem por prompt, na ordem das cenas.',
            '2. **Salve o arquivo com o número da cena**, por exemplo `cena-001.png`, `cena-002.png` (mesmo nome usado no ZIP).',
            '3. Volte ao app na etapa 5 (Imagens e storyboard) e envie cada imagem no card da cena correspondente.',
            '4. Use PNG, JPG ou WebP de até 10 MB. O número no nome não é obrigatório, mas evita trocar as imagens na hora de enviar.',
            '',
            '---',
        ];
        if (rows.length === 0) {
            linhas.push('', '_Ainda não há cenas. Gere o roteiro antes de exportar os prompts._');
        }
        for (const cena of rows) {
            const numero = String(cena.numero).padStart(3, '0');
            const bloco = [`## Cena ${cena.numero}`, '', `**Arquivo sugerido:** \`cena-${numero}.png\``];
            if (cena.descricaoVisual.trim())
                bloco.push('', `**Descrição visual:** ${cena.descricaoVisual.trim()}`);
            if (cena.imagemPath) {
                const url = `${baseUrl}/scenes/${cena.id}/image?v=${cena.versaoMidia}`;
                bloco.push('', `**Imagem atual:** ${baseUrl ? `![Cena ${cena.numero}](${url})` : `\`${url}\``}`);
            }
            bloco.push('', '**Prompt:**', '', '```text', this.promptDa(project, cena), '```');
            linhas.push('', ...bloco);
        }
        return { nome: `${base}-prompts-imagens.md`, markdown: linhas.join('\n') + '\n' };
    }
    /**
     * Documento enxuto para gerar as imagens fora do app, no formato:
     * cabeçalho com proporção/estilo e blocos de 10 cenas com "Arquivo sugerido"
     * e "Descrição visual" de cada cena.
     */
    async promptImgMarkdown(projectId) {
        const project = await this.projects.get(projectId);
        const rows = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        const linhas = [
            'Observação: Criar as imagens e renomear referente a cena que ela pertence.',
            `Proporção: ${proporcaoDe(project)}`,
            `Estilo visual: ${project.estiloVisual.trim() || 'não definido'}`,
        ];
        if (rows.length === 0) {
            linhas.push('', '_Ainda não há cenas. Gere o roteiro antes de exportar os prompts._');
            return { nome: 'prompt-criar_img.md', markdown: linhas.join('\n') + '\n' };
        }
        const TAMANHO_BLOCO = 10;
        for (let inicio = 0; inicio < rows.length; inicio += TAMANHO_BLOCO) {
            const bloco = rows.slice(inicio, inicio + TAMANHO_BLOCO);
            const primeiro = bloco[0].numero;
            const ultimo = bloco[bloco.length - 1].numero;
            linhas.push('', primeiro === ultimo ? `Cena ${primeiro}` : `Cenas ${primeiro} a ${ultimo}`);
            bloco.forEach((cena, i) => {
                if (i > 0)
                    linhas.push('');
                const numero = String(cena.numero).padStart(3, '0');
                linhas.push(`Arquivo sugerido: cena-${numero}.png`, `Descrição visual: ${cena.descricaoVisual.trim()}`);
            });
        }
        return { nome: 'prompt-criar_img.md', markdown: linhas.join('\n') + '\n' };
    }
    async updateStyle(projectId, estiloVisual) {
        const antigo = await this.projects.get(projectId);
        if (antigo.estiloVisual !== estiloVisual) {
            await this.projects.update(projectId, { estiloVisual });
            // Imagens já geradas deixam de seguir o guia de estilo atual.
            await this.prisma.scene.updateMany({
                where: { projectId, statusImagem: { in: ['gerado', 'aprovado'] } },
                data: { statusImagem: 'desatualizado' },
            });
        }
        return this.response(projectId);
    }
    async generateAll(projectId, todas = false) {
        await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        if (cenas.length === 0)
            throw new common_1.BadRequestException('Gere o roteiro antes das imagens.');
        const vazias = cenas.filter((c) => !c.descricaoVisual.trim()).map((c) => c.numero);
        if (vazias.length)
            throw new common_1.BadRequestException(`Há cenas sem descrição visual: ${vazias.join(', ')}.`);
        for (const c of cenas) {
            const precisa = !c.imagemPath || c.statusImagem === 'pendente' || c.statusImagem === 'desatualizado';
            if (todas || precisa)
                await this.jobs.enqueue(projectId, 'imagem', c.id);
        }
        return this.response(projectId);
    }
    async getScene(sceneId) {
        const scene = await this.prisma.scene.findUnique({ where: { id: sceneId } });
        if (!scene)
            throw new common_1.NotFoundException('Cena não encontrada');
        await this.projects.get(scene.projectId);
        return scene;
    }
    async generateScene(sceneId) {
        const scene = await this.getScene(sceneId);
        await this.jobs.enqueue(scene.projectId, 'imagem', scene.id);
        return this.response(scene.projectId);
    }
    async salvar(scene, data, mime) {
        const ext = files_1.MIME_PARA_EXT[mime] ?? 'png';
        const chave = (0, files_1.chaveImagem)(scene.projectId, scene.id, ext);
        await this.storage.put(chave, data, mime);
        if (scene.imagemPath && scene.imagemPath !== chave) {
            await this.storage.remove(scene.imagemPath).catch(() => undefined);
        }
        await this.prisma.scene.update({
            where: { id: scene.id },
            data: {
                imagemPath: chave,
                statusImagem: 'gerado',
                versaoMidia: { increment: 1 },
                alertaImagem: '',
            },
        });
    }
    /** Executado pela fila. */
    async gerarCena(sceneId) {
        const scene = await this.prisma.scene.findUnique({ where: { id: sceneId } });
        if (!scene)
            return;
        const project = await this.projects.get(scene.projectId);
        if (!scene.descricaoVisual.trim())
            throw new Error(`A cena ${scene.numero} não tem descrição visual.`);
        const img = await this.ai.generateImage(this.promptDa(project, scene), proporcaoDe(project));
        await this.salvar(scene, img.data, img.mime);
    }
    async upload(sceneId, input) {
        const scene = await this.getScene(sceneId);
        const base64 = input.base64.replace(/^data:[^;]+;base64,/, '');
        const data = Buffer.from(base64, 'base64');
        if (data.length === 0)
            throw new common_1.BadRequestException('Imagem inválida.');
        if (data.length > MAX_UPLOAD_BYTES)
            throw new common_1.BadRequestException('A imagem passa de 10 MB.');
        await this.salvar(scene, data, input.mime);
        return this.response(scene.projectId);
    }
    async imagem(sceneId) {
        const scene = await this.getScene(sceneId);
        if (!scene.imagemPath)
            throw new common_1.NotFoundException('Esta cena ainda não tem imagem.');
        return {
            data: await this.storage.get(scene.imagemPath),
            mime: files_1.EXT_PARA_MIME[(0, files_1.extDaChave)(scene.imagemPath)] ?? 'image/png',
        };
    }
    async approve(projectId) {
        await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({ where: { projectId } });
        const pendentes = cenas
            .filter((c) => !c.imagemPath || c.statusImagem === 'pendente' || c.statusImagem === 'desatualizado')
            .map((c) => c.numero);
        if (cenas.length === 0 || pendentes.length) {
            throw new common_1.BadRequestException(cenas.length === 0
                ? 'Gere o roteiro antes das imagens.'
                : `Falta imagem atualizada nas cenas: ${pendentes.join(', ')}.`);
        }
        await this.prisma.scene.updateMany({
            where: { projectId },
            data: { statusImagem: 'aprovado' },
        });
        return this.response(projectId);
    }
};
exports.ImagesService = ImagesService;
exports.ImagesService = ImagesService = __decorate([
    (0, common_1.Injectable)(),
    __param(4, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        jobs_service_1.JobsService,
        projects_service_1.ProjectsService, Object])
], ImagesService);
