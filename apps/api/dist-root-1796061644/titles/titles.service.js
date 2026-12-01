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
Object.defineProperty(exports, "__esModule", { value: true });
exports.TitlesService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const toDto = (t) => ({
    id: t.id,
    texto: t.texto,
    estilo: t.estilo,
    nota: t.nota,
    escolhido: t.escolhido,
});
let TitlesService = class TitlesService {
    prisma;
    ai;
    projects;
    constructor(prisma, ai, projects) {
        this.prisma = prisma;
        this.ai = ai;
        this.projects = projects;
    }
    async list(projectId) {
        await this.projects.get(projectId);
        const rows = await this.prisma.title.findMany({
            where: { projectId },
            orderBy: { nota: 'desc' },
        });
        return rows.map(toDto);
    }
    async generate(projectId) {
        const project = await this.projects.get(projectId);
        if (!project.tema.trim() && !project.ideia.trim()) {
            throw new common_1.BadRequestException('Informe o tema ou a ideia do vídeo na etapa 1.');
        }
        const gerados = await this.ai.generateJson((0, prompts_1.promptTitulos)(project), shared_1.titleGenSchema);
        const dados = gerados.slice(0, 5).map((t) => ({
            projectId,
            texto: t.texto.trim().slice(0, shared_1.MAX_TITULO).trim(),
            estilo: t.estilo?.trim() ?? '',
            nota: Math.min(10, Math.max(0, Math.round(t.nota * 10) / 10)),
        }));
        await this.prisma.$transaction([
            this.prisma.title.deleteMany({ where: { projectId } }),
            this.prisma.title.createMany({ data: dados }),
            // Alternativas novas pedem uma escolha nova: o título anterior deixa de valer.
            this.prisma.project.update({ where: { id: projectId }, data: { tituloEscolhido: '' } }),
        ]);
        return this.list(projectId);
    }
    async getTitle(titleId) {
        const title = await this.prisma.title.findUnique({ where: { id: titleId } });
        if (!title)
            throw new common_1.NotFoundException('Título não encontrado');
        await this.projects.get(title.projectId); // garante que pertence ao usuário
        return title;
    }
    async update(titleId, texto) {
        const title = await this.getTitle(titleId);
        const novo = texto.trim();
        const row = await this.prisma.title.update({ where: { id: titleId }, data: { texto: novo } });
        // Se o título escolhido foi editado, o projeto acompanha.
        if (title.escolhido) {
            await this.projects.update(title.projectId, { tituloEscolhido: novo });
        }
        return toDto(row);
    }
    async select(projectId, titleId) {
        const title = await this.getTitle(titleId);
        if (title.projectId !== projectId)
            throw new common_1.NotFoundException('Título não encontrado');
        await this.prisma.$transaction([
            this.prisma.title.updateMany({ where: { projectId }, data: { escolhido: false } }),
            this.prisma.title.update({ where: { id: titleId }, data: { escolhido: true } }),
        ]);
        await this.projects.update(projectId, { tituloEscolhido: title.texto });
        return this.list(projectId);
    }
    /**
     * Usa o título/ideia digitado na etapa 1 como título do vídeo, sem passar
     * pela geração por IA. Limita a `MAX_TITULO`, o mesmo limite do
     * `tituloEscolhido` e do editor da etapa 2.
     */
    async usarIdeia(projectId) {
        const project = await this.projects.get(projectId);
        const ideia = project.ideia.trim().slice(0, shared_1.MAX_TITULO).trim();
        if (!ideia) {
            throw new common_1.BadRequestException('A etapa 1 não tem um título ou ideia. Volte lá e preencha o campo "Título ou ideia (opcional)".');
        }
        await this.prisma.title.updateMany({ where: { projectId }, data: { escolhido: false } });
        await this.projects.update(projectId, { tituloEscolhido: ideia });
        return this.list(projectId);
    }
};
exports.TitlesService = TitlesService;
exports.TitlesService = TitlesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        projects_service_1.ProjectsService])
], TitlesService);
