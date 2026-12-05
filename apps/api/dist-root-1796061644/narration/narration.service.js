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
exports.NarrationService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const ai_service_1 = require("../ai/ai.service");
const jobs_service_1 = require("../jobs/jobs.service");
const files_1 = require("../media/files");
const narracao_1 = require("../media/narracao");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const scenes_service_1 = require("../scenes/scenes.service");
const storage_service_1 = require("../storage/storage.service");
const MAX_VERSOES = 5;
const FRASES_DE_TESTE = {
    'pt-BR': 'Olá! Esta é uma amostra da voz que vai narrar o seu vídeo, do começo ao fim, com o mesmo tom em todas as cenas.',
    en: 'Hello! This is a sample of the voice that will narrate your video from start to finish, with the same tone in every scene.',
};
let NarrationService = class NarrationService {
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
        this.jobs.register('narracao', (job) => this.gerarCena(job.alvoId));
    }
    async response(projectId) {
        const project = await this.projects.get(projectId);
        const rows = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        const scenes = rows.map(scenes_service_1.toSceneDto);
        return {
            vozNome: project.vozNome,
            vozInstrucaoTom: project.vozInstrucaoTom,
            formato: project.formato,
            narracaoNatural: project.narracaoNatural,
            narracaoVelocidade: project.narracaoVelocidade,
            pronuncia: project.pronuncia,
            scenes,
            resumo: (0, shared_1.calcularResumoRoteiro)(scenes, project.formato, project.duracaoMinutos),
            jobs: await this.jobs.listar(projectId, ['narracao']),
        };
    }
    /** Enfileira as cenas sem narração ou desatualizadas (ou todas, se pedido). */
    async generateAll(projectId, todas = false) {
        await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        if (cenas.length === 0)
            throw new common_1.BadRequestException('Gere o roteiro antes da narração.');
        const vazias = cenas.filter((c) => !c.textoNarrado.trim()).map((c) => c.numero);
        if (vazias.length) {
            throw new common_1.BadRequestException(`Há cenas sem texto narrado: ${vazias.join(', ')}.`);
        }
        for (const c of cenas) {
            const precisa = !c.audioPath || c.statusNarracao === 'pendente' || c.statusNarracao === 'desatualizado';
            if (todas || precisa)
                await this.jobs.enqueue(projectId, 'narracao', c.id);
        }
        return this.response(projectId);
    }
    async generateScene(sceneId) {
        const scene = await this.getScene(sceneId);
        await this.jobs.enqueue(scene.projectId, 'narracao', scene.id);
        return this.response(scene.projectId);
    }
    async getScene(sceneId) {
        const scene = await this.prisma.scene.findUnique({ where: { id: sceneId } });
        if (!scene)
            throw new common_1.NotFoundException('Cena não encontrada');
        await this.projects.get(scene.projectId);
        return scene;
    }
    /** Executado pela fila. Guarda a versão anterior para comparação. */
    async gerarCena(sceneId) {
        const scene = await this.prisma.scene.findUnique({ where: { id: sceneId } });
        if (!scene)
            return; // cena apagada enquanto estava na fila
        const project = await this.projects.get(scene.projectId); // valida o dono
        const texto = scene.textoNarrado.trim();
        if (!texto)
            throw new Error(`A cena ${scene.numero} não tem texto narrado.`);
        const preparado = (0, narracao_1.textoParaNarracao)((0, narracao_1.textoFalado)(texto, project.idioma), project.pronuncia, project.narracaoNatural);
        const audio = await this.ai.generateSpeech(preparado, project.narracaoNatural, project.idioma, project.narracaoVelocidade);
        const chave = (0, files_1.chaveAudio)(scene.projectId, scene.id);
        await this.storage.put(chave, audio.wav, 'audio/wav');
        await this.prisma.$transaction([
            this.prisma.sceneAudio.updateMany({ where: { sceneId }, data: { atual: false } }),
            this.prisma.sceneAudio.create({
                data: { sceneId, path: chave, duracaoMs: audio.duracaoMs, atual: true },
            }),
            this.prisma.scene.update({
                where: { id: sceneId },
                data: {
                    audioPath: chave,
                    audioDuracaoMs: audio.duracaoMs,
                    statusNarracao: 'gerado',
                    versaoMidia: { increment: 1 },
                },
            }),
        ]);
        await this.limparVersoesAntigas(sceneId);
    }
    /** Mantém as últimas MAX_VERSOES e apaga os arquivos das mais antigas. */
    async limparVersoesAntigas(sceneId) {
        const versoes = await this.prisma.sceneAudio.findMany({
            where: { sceneId },
            orderBy: { criadoEm: 'desc' },
        });
        const descartar = versoes.slice(MAX_VERSOES);
        if (!descartar.length)
            return;
        for (const v of descartar)
            await this.storage.remove(v.path).catch(() => undefined);
        await this.prisma.sceneAudio.deleteMany({ where: { id: { in: descartar.map((v) => v.id) } } });
    }
    /** Versões guardadas da cena (a mais recente primeiro). */
    async versoes(sceneId) {
        await this.getScene(sceneId);
        const rows = await this.prisma.sceneAudio.findMany({
            where: { sceneId },
            orderBy: { criadoEm: 'desc' },
        });
        return rows.map((v) => ({
            id: v.id,
            duracaoMs: v.duracaoMs,
            atual: v.atual,
            criadoEm: v.criadoEm.toISOString(),
        }));
    }
    /** Volta uma versão anterior para a cena (sem gerar de novo). */
    async usarVersao(sceneId, versaoId) {
        const scene = await this.getScene(sceneId);
        const versao = await this.prisma.sceneAudio.findFirst({ where: { id: versaoId, sceneId } });
        if (!versao)
            throw new common_1.NotFoundException('Versão de áudio não encontrada.');
        await this.prisma.$transaction([
            this.prisma.sceneAudio.updateMany({ where: { sceneId }, data: { atual: false } }),
            this.prisma.sceneAudio.update({ where: { id: versaoId }, data: { atual: true } }),
            this.prisma.scene.update({
                where: { id: sceneId },
                data: {
                    audioPath: versao.path,
                    audioDuracaoMs: versao.duracaoMs,
                    statusNarracao: 'gerado',
                    versaoMidia: { increment: 1 },
                },
            }),
        ]);
        return this.response(scene.projectId);
    }
    /** Aprovação individual da cena (a etapa aceita aprovar todas de uma vez). */
    async aprovarCena(sceneId) {
        const scene = await this.getScene(sceneId);
        if (!scene.audioPath ||
            scene.statusNarracao === 'desatualizado' ||
            scene.statusNarracao === 'pendente') {
            throw new common_1.BadRequestException(`A cena ${scene.numero} ainda não tem narração atualizada.`);
        }
        await this.prisma.scene.update({
            where: { id: sceneId },
            data: { statusNarracao: 'aprovado' },
        });
        return this.response(scene.projectId);
    }
    async audio(sceneId) {
        const scene = await this.getScene(sceneId);
        if (!scene.audioPath)
            throw new common_1.NotFoundException('Esta cena ainda não tem narração.');
        return this.storage.get(scene.audioPath);
    }
    /** Áudio de uma versão específica, para comparar antes de escolher. */
    async audioDaVersao(sceneId, versaoId) {
        await this.getScene(sceneId);
        const versao = await this.prisma.sceneAudio.findFirst({ where: { id: versaoId, sceneId } });
        if (!versao)
            throw new common_1.NotFoundException('Versão de áudio não encontrada.');
        return this.storage.get(versao.path);
    }
    /** Amostra curta com a voz do projeto, sem gravar nada. */
    async sample(projectId) {
        const project = await this.projects.get(projectId);
        const frase = FRASES_DE_TESTE[project.idioma] ?? FRASES_DE_TESTE['pt-BR'];
        const audio = await this.ai.generateSpeech((0, narracao_1.textoParaNarracao)(frase, project.pronuncia, project.narracaoNatural), project.narracaoNatural, project.idioma, project.narracaoVelocidade);
        return audio.wav;
    }
    async approve(projectId) {
        await this.projects.get(projectId);
        const cenas = await this.prisma.scene.findMany({ where: { projectId } });
        const pendentes = cenas
            .filter((c) => !c.audioPath || c.statusNarracao === 'pendente' || c.statusNarracao === 'desatualizado')
            .map((c) => c.numero);
        if (cenas.length === 0 || pendentes.length) {
            throw new common_1.BadRequestException(cenas.length === 0
                ? 'Gere o roteiro antes da narração.'
                : `Falta narração atualizada nas cenas: ${pendentes.join(', ')}.`);
        }
        await this.prisma.scene.updateMany({
            where: { projectId },
            data: { statusNarracao: 'aprovado' },
        });
        return this.response(projectId);
    }
};
exports.NarrationService = NarrationService;
exports.NarrationService = NarrationService = __decorate([
    (0, common_1.Injectable)(),
    __param(4, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        jobs_service_1.JobsService,
        projects_service_1.ProjectsService, Object])
], NarrationService);
