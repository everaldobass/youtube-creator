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
exports.ThumbnailsService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const jobs_service_1 = require("../jobs/jobs.service");
const ffmpeg_service_1 = require("../media/ffmpeg.service");
const contexto_1 = require("../media/contexto");
const files_1 = require("../media/files");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const storage_service_1 = require("../storage/storage.service");
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const limitarPalavras = (t) => t.trim().split(/\s+/).slice(0, shared_1.MAX_PALAVRAS_THUMB).join(' ');
const toDto = (t, titulo) => ({
    id: t.id,
    variacao: t.variacao,
    textoNaImagem: t.textoNaImagem,
    temImagem: Boolean(t.imagemPath),
    versao: t.imagemPath ?? '',
    escolhida: t.escolhida,
    promptImagem: (0, prompts_1.promptThumbnail)({ titulo, n: t.variacao, textoCurto: t.textoNaImagem }),
});
let ThumbnailsService = class ThumbnailsService {
    prisma;
    ai;
    jobs;
    ffmpeg;
    projects;
    storage;
    constructor(prisma, ai, jobs, ffmpeg, projects, storage) {
        this.prisma = prisma;
        this.ai = ai;
        this.jobs = jobs;
        this.ffmpeg = ffmpeg;
        this.projects = projects;
        this.storage = storage;
    }
    onModuleInit() {
        this.jobs.register('thumbnail', (job) => this.gerar(job.alvoId));
    }
    async response(projectId) {
        const project = await this.projects.get(projectId);
        const rows = await this.prisma.thumbnail.findMany({ where: { projectId }, orderBy: { variacao: 'asc' } });
        return {
            thumbnails: rows.map((t) => toDto(t, project.tituloEscolhido)),
            jobs: await this.jobs.listar(projectId, ['thumbnail']),
        };
    }
    async generateAll(projectId) {
        const project = await this.projects.get(projectId);
        if (!project.tituloEscolhido.trim()) {
            throw new common_1.BadRequestException('Escolha um título na etapa 2 antes de gerar as thumbnails.');
        }
        const roteiro = await (0, contexto_1.textoDoRoteiro)(this.prisma, projectId, 3000);
        const { textos } = await this.ai.generateJson((0, prompts_1.promptTextosThumb)({ titulo: project.tituloEscolhido, roteiro, idioma: project.idioma }), shared_1.thumbTextGenSchema);
        const base = textos.map(limitarPalavras).filter(Boolean);
        if (base.length === 0)
            throw new common_1.BadRequestException('O modelo não devolveu textos utilizáveis. Tente de novo.');
        const variacoes = Array.from({ length: shared_1.TOTAL_THUMBNAILS }, (_, i) => base[i] ?? base[i % base.length]);
        const antigas = await this.prisma.thumbnail.findMany({
            where: { projectId },
            orderBy: { variacao: 'asc' },
        });
        // Projetos antigos tinham 2 variações. Ao gerar de novo, acrescenta as que
        // faltam sem apagar as imagens já enviadas pelo usuário.
        if (antigas.length > 0 && antigas.length < shared_1.TOTAL_THUMBNAILS) {
            const faltam = shared_1.TOTAL_THUMBNAILS - antigas.length;
            const proxima = Math.max(...antigas.map((t) => t.variacao)) + 1;
            await this.prisma.thumbnail.createMany({
                data: variacoes.slice(0, faltam).map((textoNaImagem, i) => ({
                    projectId,
                    variacao: proxima + i,
                    textoNaImagem,
                })),
            });
            return this.response(projectId);
        }
        for (const a of antigas)
            if (a.imagemPath)
                await this.storage.remove(a.imagemPath).catch(() => undefined);
        await this.prisma.job.deleteMany({ where: { projectId, tipo: 'thumbnail' } });
        await this.prisma.$transaction([
            this.prisma.thumbnail.deleteMany({ where: { projectId } }),
            this.prisma.thumbnail.createMany({
                data: variacoes.map((textoNaImagem, i) => ({ projectId, variacao: i + 1, textoNaImagem })),
            }),
        ]);
        // As imagens são criadas manualmente (copiar prompt + enviar) ou uma a uma em "Refazer".
        // Assim a etapa funciona mesmo sem cota/billing para os modelos de imagem.
        return this.response(projectId);
    }
    async getThumb(id) {
        const thumb = await this.prisma.thumbnail.findUnique({ where: { id } });
        if (!thumb)
            throw new common_1.NotFoundException('Thumbnail não encontrada');
        await this.projects.get(thumb.projectId);
        return thumb;
    }
    async regenerate(id) {
        const thumb = await this.getThumb(id);
        await this.jobs.enqueue(thumb.projectId, 'thumbnail', thumb.id);
        return this.response(thumb.projectId);
    }
    async updateText(id, texto) {
        const thumb = await this.getThumb(id);
        if ((0, shared_1.contarPalavras)(texto) > shared_1.MAX_PALAVRAS_THUMB) {
            throw new common_1.BadRequestException(`O texto da thumbnail tem no máximo ${shared_1.MAX_PALAVRAS_THUMB} palavras.`);
        }
        await this.prisma.thumbnail.update({ where: { id }, data: { textoNaImagem: texto.trim() } });
        return this.response(thumb.projectId);
    }
    async select(id) {
        const thumb = await this.getThumb(id);
        await this.prisma.$transaction([
            this.prisma.thumbnail.updateMany({ where: { projectId: thumb.projectId }, data: { escolhida: false } }),
            this.prisma.thumbnail.update({ where: { id }, data: { escolhida: true } }),
        ]);
        return this.response(thumb.projectId);
    }
    /** Executado pela fila: gera, recorta para 1280x720 e salva. */
    async gerar(id) {
        const thumb = await this.prisma.thumbnail.findUnique({ where: { id } });
        if (!thumb)
            return;
        const project = await this.projects.get(thumb.projectId);
        const img = await this.ai.generateImage((0, prompts_1.promptThumbnail)({ titulo: project.tituloEscolhido, n: thumb.variacao, textoCurto: thumb.textoNaImagem }), '16:9');
        const jpg = await this.ffmpeg.redimensionar(img.data, 1280, 720);
        await this.salvarImagem(thumb, jpg);
    }
    /** Imagem enviada manualmente (Flow, Nano Banana etc.): recorta para 1280x720. */
    async upload(id, input) {
        const thumb = await this.getThumb(id);
        const base64 = input.base64.replace(/^data:[^;]+;base64,/, '');
        const data = Buffer.from(base64, 'base64');
        if (data.length === 0)
            throw new common_1.BadRequestException('Imagem inválida.');
        if (data.length > MAX_UPLOAD_BYTES)
            throw new common_1.BadRequestException('A imagem passa de 10 MB.');
        await this.salvarImagem(thumb, await this.ffmpeg.redimensionar(data, 1280, 720));
        return this.response(thumb.projectId);
    }
    async salvarImagem(thumb, jpg) {
        const chave = (0, files_1.chaveThumb)(thumb.projectId, thumb.id);
        await this.storage.put(chave, jpg, 'image/jpeg');
        if (thumb.imagemPath)
            await this.storage.remove(thumb.imagemPath).catch(() => undefined);
        await this.prisma.thumbnail.update({ where: { id: thumb.id }, data: { imagemPath: chave } });
    }
    async imagem(id) {
        const thumb = await this.getThumb(id);
        if (!thumb.imagemPath)
            throw new common_1.NotFoundException('Esta thumbnail ainda não tem imagem.');
        return { data: await this.storage.get(thumb.imagemPath), variacao: thumb.variacao };
    }
};
exports.ThumbnailsService = ThumbnailsService;
exports.ThumbnailsService = ThumbnailsService = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        jobs_service_1.JobsService,
        ffmpeg_service_1.FfmpegService,
        projects_service_1.ProjectsService, Object])
], ThumbnailsService);
