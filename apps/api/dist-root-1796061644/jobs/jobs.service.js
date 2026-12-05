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
const request_context_1 = require("../auth/request-context");
/** Vagas simultâneas por tipo. Render usa 1 para não saturar CPU/disco. */
const LIMITES = { render: 1 };
const PADRAO_SIMULTANEOS = Number(process.env.JOBS_SIMULTANEOS ?? 2);
/** Histórico mantido por alvo (concluídos/erros antigos são podados). */
const HISTORICO_POR_ALVO = 20;
const toJobDto = (j) => ({
    id: j.id,
    tipo: j.tipo,
    alvoId: j.alvoId,
    status: j.status,
    erro: j.erro,
    progresso: j.progresso,
    etapa: j.etapa,
    tentativas: j.tentativas,
    maxTentativas: j.maxTentativas,
    createdAt: j.createdAt.toISOString(),
    updatedAt: j.updatedAt.toISOString(),
});
exports.toJobDto = toJobDto;
/**
 * Fila persistida no banco, executada em memória por um pool simples.
 * O estado fica em `Job`, então o usuário continua vendo progresso após
 * recarregar a página ou reiniciar a API. A interface (`enqueue`, `listar`,
 * `retry`) é a mesma que um driver BullMQ usaria.
 */
let JobsService = JobsService_1 = class JobsService {
    prisma;
    log = new common_1.Logger(JobsService_1.name);
    handlers = new Map();
    fila = [];
    rodandoPorTipo = new Map();
    rodando = 0;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async onModuleInit() {
        // Jobs interrompidos por um restart: voltam para a fila (até o limite de tentativas).
        const ativos = await this.prisma.job.findMany({
            where: { status: { in: ['fila', 'executando'] } },
        });
        for (const job of ativos) {
            if (job.status === 'fila' || job.tentativas < job.maxTentativas) {
                await this.prisma.job.update({
                    where: { id: job.id },
                    data: { status: 'fila', erro: null, etapa: 'Aguardando processamento' },
                });
                this.fila.push({ id: job.id, tipo: job.tipo });
            }
            else {
                await this.prisma.job.update({
                    where: { id: job.id },
                    data: { status: 'erro', erro: 'Interrompido porque a API foi reiniciada.' },
                });
            }
        }
        // Exportações órfãs (o processo morreu antes do catch) não podem ficar "executando" para sempre.
        await this.prisma.export.updateMany({
            where: { status: { in: ['fila', 'executando'] } },
            data: {
                status: 'erro',
                erro: 'Interrompido porque a API foi reiniciada. Monte o vídeo de novo.',
                etapa: '',
            },
        });
        await this.limparOrfaos();
        this.bombear();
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
        const job = await this.prisma.$transaction(async (tx) => {
            const criado = await tx.job.create({
                data: { projectId, tipo, alvoId: alvoId ?? null, status: 'fila' },
            });
            // Mantém histórico recente por alvo, sem crescer para sempre.
            const antigos = await tx.job.findMany({
                where: { projectId, tipo, alvoId: alvoId ?? null, status: { in: ['concluido', 'erro'] } },
                orderBy: { createdAt: 'desc' },
                skip: HISTORICO_POR_ALVO,
                select: { id: true },
            });
            if (antigos.length) {
                await tx.job.deleteMany({ where: { id: { in: antigos.map((j) => j.id) } } });
            }
            return criado;
        });
        this.fila.push({ id: job.id, tipo: job.tipo });
        this.bombear();
        return job;
    }
    /** Busca o job (sem validar dono; o controller valida o projeto). */
    async buscar(jobId) {
        const job = await this.prisma.job.findUnique({ where: { id: jobId } });
        if (!job)
            throw new common_1.NotFoundException('Job não encontrado');
        return job;
    }
    /** Reenfileira um job. O chamador já validou que o projeto é do usuário. */
    async retry(jobId) {
        const job = await this.prisma.job.findUnique({ where: { id: jobId } });
        if (!job)
            throw new common_1.NotFoundException('Job não encontrado');
        const novo = await this.enqueue(job.projectId, job.tipo, job.alvoId ?? undefined);
        return (0, exports.toJobDto)(novo);
    }
    /** Progresso ao vivo (0 a 100) + etapa legível. */
    async progresso(jobId, progresso, etapa) {
        await this.prisma.job
            .update({
            where: { id: jobId },
            data: {
                progresso: Math.max(0, Math.min(100, Math.round(progresso))),
                ...(etapa ? { etapa } : {}),
            },
        })
            .catch(() => undefined);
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
    vagasDoTipo(tipo) {
        return LIMITES[tipo] ?? PADRAO_SIMULTANEOS;
    }
    bombear() {
        let i = 0;
        while (i < this.fila.length && this.rodando < PADRAO_SIMULTANEOS) {
            const item = this.fila[i];
            const rodandoTipo = this.rodandoPorTipo.get(item.tipo) ?? 0;
            if (rodandoTipo >= this.vagasDoTipo(item.tipo)) {
                i++;
                continue;
            }
            this.fila.splice(i, 1);
            this.rodando++;
            void this.executar(item.id)
                .catch((e) => this.log.error(`Falha inesperada no job ${item.id}: ${e}`))
                .finally(() => {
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
        this.rodandoPorTipo.set(job.tipo, (this.rodandoPorTipo.get(job.tipo) ?? 0) + 1);
        try {
            await this.prisma.job.update({
                where: { id },
                data: { status: 'executando', tentativas: { increment: 1 }, erro: null, progresso: 0 },
            });
            if (!handler)
                throw new Error(`Sem executor para o tipo "${job.tipo}"`);
            // O job roda fora da requisição: restaura o contexto do dono do projeto.
            const usuario = await this.donoDoProjeto(job.projectId);
            if (!usuario) {
                // Projeto apagado enquanto o job esperava: não há o que executar.
                await this.prisma.job.delete({ where: { id } }).catch(() => undefined);
                return;
            }
            await (0, request_context_1.executarComUsuario)(usuario, () => handler(job));
            await this.prisma.job.update({
                where: { id },
                data: { status: 'concluido', progresso: 100, etapa: '' },
            });
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            this.log.error(`Job ${job.tipo} ${job.alvoId ?? ''} falhou: ${msg}`);
            const tentativas = job.tentativas + 1;
            const podeTentarDeNovo = tentativas < job.maxTentativas;
            await this.prisma.job
                .update({
                where: { id },
                data: {
                    status: podeTentarDeNovo ? 'fila' : 'erro',
                    erro: podeTentarDeNovo ? null : msg.slice(0, 500),
                    etapa: podeTentarDeNovo ? 'Nova tentativa agendada' : '',
                },
            })
                .catch(() => undefined);
            if (podeTentarDeNovo) {
                this.fila.push({ id, tipo: job.tipo });
                const espera = Math.min(30_000, 1000 * 2 ** tentativas);
                setTimeout(() => this.bombear(), espera).unref?.();
            }
        }
        finally {
            const atual = (this.rodandoPorTipo.get(job.tipo) ?? 1) - 1;
            if (atual <= 0)
                this.rodandoPorTipo.delete(job.tipo);
            else
                this.rodandoPorTipo.set(job.tipo, atual);
        }
    }
    async donoDoProjeto(projectId) {
        const projeto = await this.prisma.project.findUnique({
            where: { id: projectId },
            include: { user: true },
        });
        if (!projeto)
            return null;
        return {
            id: projeto.user.id,
            email: projeto.user.email,
            nome: projeto.user.nome,
            papel: projeto.user.papel === 'admin' ? 'admin' : 'usuario',
            sessionId: `job:${projectId}`,
        };
    }
};
exports.JobsService = JobsService;
exports.JobsService = JobsService = JobsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], JobsService);
