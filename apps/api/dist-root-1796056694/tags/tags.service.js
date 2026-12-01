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
exports.TagsService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const contexto_1 = require("../media/contexto");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
let TagsService = class TagsService {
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
        const rows = await this.prisma.tag.findMany({ where: { projectId }, orderBy: { ordem: 'asc' } });
        const tags = rows.map((t) => t.texto);
        return { tags, totalCaracteres: (0, shared_1.totalCaracteresTags)(tags) };
    }
    async gravar(projectId, tags) {
        await this.prisma.$transaction([
            this.prisma.tag.deleteMany({ where: { projectId } }),
            this.prisma.tag.createMany({ data: tags.map((texto, ordem) => ({ projectId, texto, ordem })) }),
        ]);
        return this.list(projectId);
    }
    async generate(projectId) {
        const project = await this.projects.get(projectId);
        if (!project.tituloEscolhido.trim()) {
            throw new common_1.BadRequestException('Escolha um título na etapa 2 antes de gerar as tags.');
        }
        const roteiro = await (0, contexto_1.textoDoRoteiro)(this.prisma, projectId);
        if (!roteiro)
            throw new common_1.BadRequestException('Gere o roteiro antes das tags.');
        const bruto = await this.ai.generateJson((0, prompts_1.promptTags)({
            titulo: project.tituloEscolhido,
            tema: project.tema,
            roteiro,
            idioma: project.idioma,
        }), shared_1.tagsGenSchema);
        // Limpa, tira repetidas, mantém no máximo 25 e respeita o limite de 500
        // caracteres, preservando a ordem (da mais ampla à mais específica).
        const vistos = new Set();
        const tags = [];
        for (const t of bruto) {
            if (tags.length >= shared_1.MAX_TAGS)
                break;
            const limpa = t.replace(/^#/, '').replace(/,/g, ' ').trim().slice(0, 100);
            const chave = limpa.toLowerCase();
            if (!limpa || vistos.has(chave))
                continue;
            if ((0, shared_1.totalCaracteresTags)([...tags, limpa]) > shared_1.MAX_CARACTERES_TAGS)
                break;
            vistos.add(chave);
            tags.push(limpa);
        }
        if (tags.length === 0)
            throw new common_1.BadRequestException('O modelo não devolveu tags utilizáveis. Tente de novo.');
        return this.gravar(projectId, tags);
    }
    async save(projectId, entrada) {
        await this.projects.get(projectId);
        const tags = entrada.map((t) => t.replace(/,/g, ' ').trim()).filter(Boolean);
        if ((0, shared_1.totalCaracteresTags)(tags) > shared_1.MAX_CARACTERES_TAGS) {
            throw new common_1.BadRequestException(`As tags passam de ${shared_1.MAX_CARACTERES_TAGS} caracteres. Remova algumas.`);
        }
        return this.gravar(projectId, tags);
    }
};
exports.TagsService = TagsService;
exports.TagsService = TagsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        projects_service_1.ProjectsService])
], TagsService);
