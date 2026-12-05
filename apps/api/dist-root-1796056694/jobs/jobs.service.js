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
var JobsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobsService = exports.toJobDto = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const MAX_SIMULTANEOS = 2;
const toJobDto = (j) => ({
    id: j.id,
    tipo: j.tipo,
    alvoId: j.alvoId,
    status: j.status,
    erro: j.erro,
});
exports.toJobDto = toJobDto;
/**
 * Fila de jobs em memória (MVP). O estado de cada job fica no banco, então a tela
 * consegue acompanhar o progresso mesmo depois de fechar e reabrir a aba.
 * Para escalar, troque por BullMQ mantendo esta mesma interface.
 */
let JobsService = JobsService_1 = class JobsService {
    prisma;
    log = new common_1.Logger(JobsService_1.name);
    handlers = new Map();
    fila = [];
    rodando = 0;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async onModuleInit() {
        // Jobs que estavam no ar quando a API foi encerrada não continuam sozinhos.
        await this.prisma.job.updateMany({
            where: { status: { in: ['fila', 'executando'] } },
            data: { status: 'erro', erro: 'Interrompido porque a API foi reiniciada. Tente de novo.' },
        });
        await this.limparOrfaos();
    }
    /** Remove jobs cujo alvo (cena, thumbnail ou exportação) já foi apagado. */
    async limparOrfaos() {
        const [cenas, thumbs, exports, visuais] = await Promise.all([
            this.prisma.scene.findMany({ select: { id: true } }),
            this.prisma.thumbnail.findMany({ select: { id: true } }),
            this.prisma.export.findMany({ select: { id: true } }),
            this.prisma.visualAsset.findMany({ select: { id: true } }),
        ]);
        const grupos = [
            { tipos: ['narracao', 'imagem'], ids: cenas.map((s) => s.id) },
            { tipos: ['thumbnail'], ids: thumbs.map((t) => t.id) },
            { tipos: ['render'], ids: exports.map((e) => e.id) },
            { tipos: ['visual'], ids: visuais.map((v) => v.id) },
        ];
        for (const { tipos, ids } of grupos) {
            await this.prisma.job.deleteMany({
                where: {
                    tipo: { in: tipos },
                    ...(ids.length ? { OR: [{ alvoId: null }, { alvoId: { notIn: ids } }] } : {}),
                },
            });
        }
    }
    register(tipo, handler) {
        this.handlers.set(tipo, handler);
    }
    async enqueue(projectId, tipo, alvoId) {
        const existente = await this.prisma.job.findFirst({
            where: { projectId, tipo, alvoId: alvoId ?? null, status: { in: ['fila', 'executando'] } },
        });
        if (existente)
            return existente;
        // Remove registros antigos (concluídos ou com erro) do mesmo alvo.
        await this.prisma.job.deleteMany({
            where: { projectId, tipo, alvoId: alvoId ?? null, status: { in: ['concluido', 'erro'] } },
        });
        const job = await this.prisma.job.create({
            data: { projectId, tipo, alvoId: alvoId ?? null, status: 'fila' },
        });
        this.fila.push(job.id);
        this.bombear();
        return job;
    }
    async retry(jobId) {
        const job = await this.prisma.job.findUnique({ where: { id: jobId } });
        if (!job)
            return null;
        const novo = await this.enqueue(job.projectId, job.tipo, job.alvoId ?? undefined);
        return (0, exports.toJobDto)(novo);
    }
    /** Jobs ainda ativos ou que falharam, para a tela mostrar progresso e erros. */
    async listar(projectId, tipos) {
        const rows = await this.prisma.job.findMany({
            where: {
                projectId,
                status: { in: ['fila', 'executando', 'erro'] },
                ...(tipos ? { tipo: { in: tipos } } : {}),
            },
            orderBy: { createdAt: 'asc' },
        });
        return rows.map(exports.toJobDto);
    }
    bombear() {
        while (this.rodando < MAX_SIMULTANEOS && this.fila.length > 0) {
            const id = this.fila.shift();
            this.rodando++;
            void this.executar(id).finally(() => {
                this.rodando--;
                this.bombear();
            });
        }
    }
    async executar(id) {
        const job = await this.prisma.job.findUnique({ where: { id } });
        if (!job)
            return;
        const handler = this.handlers.get(job.tipo);
        await this.prisma.job.update({
            where: { id },
            data: { status: 'executando', tentativas: { increment: 1 }, erro: null },
        });
        try {
            if (!handler)
                throw new Error(`Sem executor para o tipo "${job.tipo}"`);
            await handler(job);
            await this.prisma.job.update({ where: { id }, data: { status: 'concluido' } });
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            this.log.error(`Job ${job.tipo} ${job.alvoId ?? ''} falhou: ${msg}`);
            await this.prisma.job
                .update({ where: { id }, data: { status: 'erro', erro: msg.slice(0, 500) } })
                .catch(() => undefined);
        }
    }
};
exports.JobsService = JobsService;
exports.JobsService = JobsService = JobsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], JobsService);
