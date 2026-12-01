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
exports.ProjectsService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const prisma_service_1 = require("../prisma/prisma.service");
const storage_service_1 = require("../storage/storage.service");
function toDto(p) {
    return {
        id: p.id,
        ideia: p.ideia,
        tema: p.tema,
        publico: p.publico,
        formato: p.formato,
        duracaoMinutos: p.duracaoMinutos,
        idioma: p.idioma,
        tituloEscolhido: p.tituloEscolhido,
        vozNome: p.vozNome,
        vozInstrucaoTom: p.vozInstrucaoTom,
        narracaoNatural: p.narracaoNatural,
        narracaoVelocidade: p.narracaoVelocidade,
        pronuncia: p.pronuncia,
        estiloVisual: p.estiloVisual,
        descricao: p.descricao,
        efeitoCamera: p.efeitoCamera,
        usarCameraSugerida: p.usarCameraSugerida,
        legendasAtivas: p.legendasAtivas,
        legendaTamanho: p.legendaTamanho,
        legendaPosicao: p.legendaPosicao,
        legendaEstilo: p.legendaEstilo,
        legendaFonte: p.legendaFonte,
        legendaCor: p.legendaCor,
        editorialStatus: p.editorialStatus,
        roteiroManual: p.roteiroManual,
        fontesRoteiro: p.fontesRoteiro,
        revisaoFinalEm: p.revisaoFinalEm?.toISOString() ?? null,
        etapaAtual: p.etapaAtual,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
    };
}
let ProjectsService = class ProjectsService {
    prisma;
    storage;
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    /** Shorts têm limite menor que vídeos longos (ver LIMITES_FORMATO). */
    validarDuracao(formato, duracaoMinutos) {
        const max = shared_1.LIMITES_FORMATO[formato].maxMinutos;
        if (duracaoMinutos > max) {
            throw new common_1.BadRequestException(`A duração máxima para ${formato === 'shorts' ? 'Shorts' : 'vídeos longos'} é ${max} minutos.`);
        }
    }
    async list() {
        const userId = await this.prisma.localUserId();
        const rows = await this.prisma.project.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
        });
        return rows.map(toDto);
    }
    async get(id) {
        const userId = await this.prisma.localUserId();
        const row = await this.prisma.project.findFirst({ where: { id, userId } });
        if (!row)
            throw new common_1.NotFoundException('Projeto não encontrado');
        return toDto(row);
    }
    async create(input) {
        this.validarDuracao(input.formato, input.duracaoMinutos);
        const userId = await this.prisma.localUserId();
        const row = await this.prisma.project.create({ data: { ...input, userId } });
        return toDto(row);
    }
    async update(id, input) {
        const project = await this.get(id);
        this.validarDuracao(input.formato ?? project.formato, input.duracaoMinutos ?? project.duracaoMinutos);
        const row = await this.prisma.project.update({ where: { id }, data: input });
        return toDto(row);
    }
    /** Aprova a etapa informada e libera a próxima (nunca volta nem pula etapas). */
    async advance(id, etapa) {
        const project = await this.get(id);
        const atual = shared_1.STEP_SLUGS.indexOf(project.etapaAtual);
        if (shared_1.STEP_SLUGS.indexOf(etapa) > atual) {
            throw new common_1.BadRequestException('Conclua as etapas anteriores antes de avançar.');
        }
        const proxima = (0, shared_1.proximaEtapa)(etapa);
        if (shared_1.STEP_SLUGS.indexOf(proxima) <= atual)
            return project;
        const row = await this.prisma.project.update({ where: { id }, data: { etapaAtual: proxima } });
        return toDto(row);
    }
    /**
     * Copia definições, títulos, cenas, tags e capítulos. Mídias (áudio, imagens,
     * thumbnails) não são copiadas e precisam ser geradas de novo na cópia.
     */
    async duplicate(id) {
        const original = await this.get(id);
        const userId = await this.prisma.localUserId();
        const { id: _id, createdAt: _c, updatedAt: _u, revisaoFinalEm: _r, editorialStatus: _e, ...rest } = original;
        const [titles, scenes, tags, chapters] = await Promise.all([
            this.prisma.title.findMany({ where: { projectId: id }, orderBy: { nota: 'desc' } }),
            this.prisma.scene.findMany({ where: { projectId: id }, orderBy: { numero: 'asc' } }),
            this.prisma.tag.findMany({ where: { projectId: id }, orderBy: { ordem: 'asc' } }),
            this.prisma.chapter.findMany({ where: { projectId: id } }),
        ]);
        // Sem mídia, a cópia para na etapa em que os textos copiados bastam.
        const limite = scenes.length
            ? shared_1.STEP_SLUGS.indexOf('roteiro')
            : titles.length
                ? shared_1.STEP_SLUGS.indexOf('titulos')
                : 0;
        const etapaAtual = shared_1.STEP_SLUGS[Math.min(shared_1.STEP_SLUGS.indexOf(original.etapaAtual), limite)];
        const row = await this.prisma.$transaction(async (tx) => {
            const novo = await tx.project.create({
                data: {
                    ...rest,
                    userId,
                    etapaAtual,
                    editorialStatus: 'nao_revisado',
                    ideia: rest.ideia ? `${rest.ideia} (cópia)` : '',
                },
            });
            if (titles.length) {
                await tx.title.createMany({
                    data: titles.map((t) => ({
                        projectId: novo.id,
                        texto: t.texto,
                        estilo: t.estilo,
                        nota: t.nota,
                        escolhido: t.escolhido,
                    })),
                });
            }
            if (scenes.length) {
                await tx.scene.createMany({
                    data: scenes.map((s) => ({
                        projectId: novo.id,
                        numero: s.numero,
                        textoNarrado: s.textoNarrado,
                        duracaoSegundos: s.duracaoSegundos,
                        descricaoVisual: s.descricaoVisual,
                    })),
                });
            }
            if (tags.length) {
                await tx.tag.createMany({
                    data: tags.map((t) => ({ projectId: novo.id, texto: t.texto, ordem: t.ordem })),
                });
            }
            if (chapters.length) {
                await tx.chapter.createMany({
                    data: chapters.map((c) => ({ projectId: novo.id, tempo: c.tempo, titulo: c.titulo })),
                });
            }
            return novo;
        });
        return toDto(row);
    }
    async remove(id) {
        await this.get(id);
        await this.prisma.project.delete({ where: { id } });
        // O banco já apagou em cascata; remove também os arquivos do projeto.
        await this.storage.removePrefix(`projects/${id}`).catch(() => undefined);
    }
};
exports.ProjectsService = ProjectsService;
exports.ProjectsService = ProjectsService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Object])
], ProjectsService);
