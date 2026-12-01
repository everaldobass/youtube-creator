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
exports.DescriptionService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const ai_service_1 = require("../ai/ai.service");
const prompts_1 = require("../ai/prompts");
const contexto_1 = require("../media/contexto");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const emSegundos = (tempo) => tempo
    .split(':')
    .map(Number)
    .reduce((acc, n) => acc * 60 + (Number.isFinite(n) ? n : 0), 0);
/** Cena que está no ar no instante informado; o capítulo começa no início dela. */
function cenaNoInstante(linha, ms) {
    let atual = linha[0];
    for (const cena of linha) {
        if (cena.inicioMs > ms)
            break;
        atual = cena;
    }
    return atual;
}
/** Título de reserva a partir da própria narração, sem cortar palavra no meio. */
function tituloDaCena(texto, indice, ingles) {
    const limpo = texto.replace(/\s+/g, ' ').trim();
    if (!limpo)
        return ingles ? `Part ${indice}` : `Parte ${indice}`;
    const corte = limpo.slice(0, 60);
    const ultimoEspaco = corte.lastIndexOf(' ');
    const frase = (ultimoEspaco > 25 ? corte.slice(0, ultimoEspaco) : corte).replace(/[.,;:!?…]+$/, '');
    return frase.charAt(0).toUpperCase() + frase.slice(1);
}
/**
 * Distribui os capítulos a cada ~3 minutos, do início ao fim do vídeo, sempre
 * no começo de uma cena real (o YouTube só aceita tempos que existem no vídeo).
 */
function ancorasCapitulos(linha) {
    if (linha.length === 0)
        return [];
    const ultima = linha[linha.length - 1];
    const totalSegundos = Math.max(0, (ultima.inicioMs + ultima.duracaoMs) / 1000);
    if (totalSegundos < 1)
        return [];
    // Teto: nenhum trecho fica com mais de ~3 minutos sem um capítulo novo.
    const quantidade = Math.min(shared_1.MAX_CAPITULOS, Math.max(shared_1.MIN_CAPITULOS, Math.ceil(totalSegundos / shared_1.INTERVALO_CAPITULO_SEGUNDOS)));
    const ancoras = [];
    for (let i = 0; i < quantidade; i++) {
        const alvoMs = (i * totalSegundos * 1000) / quantidade;
        const cena = cenaNoInstante(linha, alvoMs);
        const segundos = Math.round(cena.inicioMs / 1000);
        const tempo = (0, shared_1.formatarTempo)(segundos);
        if (!ancoras.some((a) => a.tempo === tempo)) {
            ancoras.push({ tempo, segundos, cena });
        }
    }
    if (ancoras[0] && ancoras[0].tempo !== '00:00') {
        ancoras.unshift({ tempo: '00:00', segundos: 0, cena: linha[0] });
    }
    return ancoras;
}
let DescriptionService = class DescriptionService {
    prisma;
    ai;
    projects;
    constructor(prisma, ai, projects) {
        this.prisma = prisma;
        this.ai = ai;
        this.projects = projects;
    }
    async response(projectId) {
        const project = await this.projects.get(projectId);
        const [capitulos, cenas] = await Promise.all([
            this.prisma.chapter.findMany({ where: { projectId } }),
            this.prisma.scene.findMany({ where: { projectId }, orderBy: { numero: 'asc' } }),
        ]);
        const linha = (0, contexto_1.linhaDoTempo)(cenas);
        const ultima = linha[linha.length - 1];
        return {
            descricao: project.descricao,
            capitulos: capitulos
                .map((c) => ({ tempo: c.tempo, titulo: c.titulo }))
                .sort((a, b) => emSegundos(a.tempo) - emSegundos(b.tempo)),
            temRoteiro: cenas.length > 0,
            duracaoSegundos: ultima ? Math.round((ultima.inicioMs + ultima.duracaoMs) / 1000) : 0,
            duracaoAlvoSegundos: project.duracaoMinutos * 60,
        };
    }
    async generate(projectId) {
        const project = await this.projects.get(projectId);
        if (!project.tituloEscolhido.trim()) {
            throw new common_1.BadRequestException('Escolha um título na etapa 2 antes de gerar a descrição.');
        }
        const cenas = await this.prisma.scene.findMany({
            where: { projectId },
            orderBy: { numero: 'asc' },
        });
        if (cenas.length === 0)
            throw new common_1.BadRequestException('Gere o roteiro antes da descrição.');
        // Tempos reais de início de cada cena (usa a duração do áudio quando já existe).
        const linha = (0, contexto_1.linhaDoTempo)(cenas);
        const ancoras = ancorasCapitulos(linha);
        const inicios = linha.map((c) => ({
            tempo: (0, shared_1.formatarTempo)(c.inicioMs / 1000),
            segundos: Math.round(c.inicioMs / 1000),
            resumo: c.texto.trim().slice(0, 90),
        }));
        const roteiro = await (0, contexto_1.textoDoRoteiro)(this.prisma, projectId, 3000);
        const ingles = project.idioma === 'en';
        const ia = await this.ai.generateJson((0, prompts_1.promptDescricao)({
            titulo: project.tituloEscolhido,
            roteiro,
            idioma: project.idioma,
            cenas: inicios.map((i) => ({ tempo: i.tempo, resumo: i.resumo })),
            ancoras: ancoras.map((a) => a.tempo),
        }), shared_1.descGenSchema);
        // Os tempos são sempre os das âncoras calculadas: o vídeo inteiro fica
        // coberto, mesmo que o modelo escolha outra lista. Dele aproveitamos apenas
        // o título de cada âncora; quando falta, usamos o início da narração da cena.
        const titulosPorSegundo = new Map();
        for (const c of ia.capitulos) {
            const segundos = Math.round(emSegundos(c.tempo.trim()));
            const titulo = c.titulo.trim();
            if (Number.isFinite(segundos) && titulo)
                titulosPorSegundo.set(segundos, titulo);
        }
        const capitulos = ancoras.map((a, i) => ({
            tempo: a.tempo,
            titulo: titulosPorSegundo.get(a.segundos) ?? tituloDaCena(a.cena.texto, i + 1, ingles),
        }));
        const hashtags = ia.hashtags
            .map((h) => '#' + h.replace(/^#+/, '').replace(/\s+/g, ''))
            .filter((h) => h.length > 1)
            .slice(0, 5);
        const descricao = [
            ia.gancho.trim(),
            ia.resumo.trim(),
            'Capítulos:\n' + capitulos.map((c) => `${c.tempo} ${c.titulo}`).join('\n'),
            ia.chamadaInscricao.trim(),
            hashtags.join(' '),
        ]
            .filter(Boolean)
            .join('\n\n');
        await this.prisma.$transaction([
            this.prisma.chapter.deleteMany({ where: { projectId } }),
            this.prisma.chapter.createMany({ data: capitulos.map((c) => ({ projectId, ...c })) }),
        ]);
        await this.projects.update(projectId, { descricao });
        return this.response(projectId);
    }
    async save(projectId, descricao) {
        await this.projects.update(projectId, { descricao });
        return this.response(projectId);
    }
};
exports.DescriptionService = DescriptionService;
exports.DescriptionService = DescriptionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_service_1.AiService,
        projects_service_1.ProjectsService])
], DescriptionService);
