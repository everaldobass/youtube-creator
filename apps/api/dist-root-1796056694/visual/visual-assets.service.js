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
exports.VisualAssetsService = void 0;
const common_1 = require("@nestjs/common");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const jobs_service_1 = require("../jobs/jobs.service");
const files_1 = require("../media/files");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const storage_service_1 = require("../storage/storage.service");
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
let VisualAssetsService = class VisualAssetsService {
    prisma;
    ai;
    jobs;
    projects;
    storage;
    constructor(prisma, ai, jobs, projects, storage) {
        this.prisma = prisma;
        this.ai = ai;
        this.jobs = jobs;
        this.projects = projects;
        this.storage = storage;
    }
    onModuleInit() {
        this.jobs.register('visual', (job) => this.gerar(job.alvoId));
    }
    promptDe(asset, project) {
        return (0, prompts_1.promptVisualAsset)({
            tipo: asset.tipo === 'linha-do-tempo' ? 'linha-do-tempo' : 'mapa',
            titulo: asset.titulo,
            periodo: asset.periodo,
            descricao: asset.descricao,
            estiloVisual: project.estiloVisual,
            proporcao: project.formato === 'shorts' ? '9:16' : '16:9',
        });
    }
    dto(asset) {
        return {
            id: asset.id,
            sceneNumero: asset.sceneNumero,
            tipo: asset.tipo,
            titulo: asset.titulo,
            periodo: asset.periodo,
            descricao: asset.descricao,
            prompt: asset.prompt,
            temImagem: Boolean(asset.imagemPath),
            versao: asset.imagemPath ?? 'sem-imagem',
        };
    }
    async response(projectId) {
        await this.projects.get(projectId);
        const assets = await this.prisma.visualAsset.findMany({
            where: { projectId },
            orderBy: { criadoEm: 'asc' },
        });
        return {
            assets: assets.map((a) => this.dto(a)),
            jobs: await this.jobs.listar(projectId, ['visual']),
        };
    }
    async get(assetId) {
        const asset = await this.prisma.visualAsset.findUnique({ where: { id: assetId } });
        if (!asset)
            throw new common_1.NotFoundException('Elemento visual não encontrado');
        await this.projects.get(asset.projectId);
        return asset;
    }
    async create(projectId, input) {
        const project = await this.projects.get(projectId);
        if (!input.titulo.trim() && !input.descricao.trim()) {
            throw new common_1.BadRequestException('Descreva o mapa ou a linha do tempo antes de gerar.');
        }
        if (input.sceneNumero) {
            const existe = await this.prisma.scene.findFirst({
                where: { projectId, numero: input.sceneNumero },
            });
            if (!existe)
                throw new common_1.BadRequestException(`A cena ${input.sceneNumero} não existe.`);
        }
        const base = {
            projectId,
            tipo: input.tipo,
            sceneNumero: input.sceneNumero ?? null,
            titulo: input.titulo,
            periodo: input.periodo,
            descricao: input.descricao,
        };
        const asset = await this.prisma.visualAsset.create({
            data: {
                ...base,
                prompt: this.promptDe(base, project),
            },
        });
        await this.jobs.enqueue(projectId, 'visual', asset.id);
        return this.response(projectId);
    }
    async update(assetId, input) {
        const asset = await this.get(assetId);
        const project = await this.projects.get(asset.projectId);
        const dados = {
            titulo: input.titulo ?? asset.titulo,
            periodo: input.periodo ?? asset.periodo,
            descricao: input.descricao ?? asset.descricao,
            sceneNumero: input.sceneNumero === undefined ? asset.sceneNumero : input.sceneNumero,
        };
        const atualizado = await this.prisma.visualAsset.update({
            where: { id: assetId },
            data: {
                ...dados,
                prompt: this.promptDe({ ...asset, ...dados }, project),
            },
        });
        return this.response(atualizado.projectId);
    }
    async regenerate(assetId) {
        const asset = await this.get(assetId);
        await this.jobs.enqueue(asset.projectId, 'visual', asset.id);
        return this.response(asset.projectId);
    }
    async remove(assetId) {
        const asset = await this.get(assetId);
        if (asset.imagemPath)
            await this.storage.remove(asset.imagemPath).catch(() => undefined);
        await this.prisma.$transaction([
            this.prisma.job.deleteMany({ where: { tipo: 'visual', alvoId: assetId } }),
            this.prisma.visualAsset.delete({ where: { id: assetId } }),
        ]);
        return this.response(asset.projectId);
    }
    async gerar(assetId) {
        const asset = await this.prisma.visualAsset.findUnique({ where: { id: assetId } });
        if (!asset)
            return;
        const project = await this.projects.get(asset.projectId);
        const prompt = this.promptDe(asset, project);
        const img = await this.ai.generateImage(prompt, project.formato === 'shorts' ? '9:16' : '16:9');
        const ext = files_1.MIME_PARA_EXT[img.mime] ?? 'png';
        const chave = (0, files_1.chaveVisual)(asset.projectId, asset.id, ext);
        await this.storage.put(chave, img.data, img.mime);
        if (asset.imagemPath && asset.imagemPath !== chave) {
            await this.storage.remove(asset.imagemPath).catch(() => undefined);
        }
        await this.prisma.visualAsset.update({
            where: { id: assetId },
            data: { imagemPath: chave, prompt },
        });
    }
    async upload(assetId, base64, mime) {
        const asset = await this.get(assetId);
        const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
        if (!data.length)
            throw new common_1.BadRequestException('Imagem inválida.');
        if (data.length > MAX_UPLOAD_BYTES)
            throw new common_1.BadRequestException('A imagem passa de 10 MB.');
        const ext = files_1.MIME_PARA_EXT[mime] ?? 'png';
        const chave = (0, files_1.chaveVisual)(asset.projectId, asset.id, ext);
        await this.storage.put(chave, data, mime);
        if (asset.imagemPath && asset.imagemPath !== chave) {
            await this.storage.remove(asset.imagemPath).catch(() => undefined);
        }
        await this.prisma.visualAsset.update({ where: { id: assetId }, data: { imagemPath: chave } });
        return this.response(asset.projectId);
    }
    async imagem(assetId) {
        const asset = await this.get(assetId);
        if (!asset.imagemPath)
            throw new common_1.NotFoundException('Este elemento visual ainda não tem imagem.');
        const ext = (0, files_1.extDaChave)(asset.imagemPath);
        return {
            data: await this.storage.get(asset.imagemPath),
            mime: ext === 'jpg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png',
        };
    }
};
exports.VisualAssetsService = VisualAssetsService;
exports.VisualAssetsService = VisualAssetsService = __decorate([
    (0, common_1.Injectable)(),
    __param(4, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        jobs_service_1.JobsService,
        projects_service_1.ProjectsService, Object])
], VisualAssetsService);
