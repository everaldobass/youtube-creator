import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Job } from '@prisma/client';
import { JobDto, JobStatus, JobTipo } from '@yt/shared';
import { PrismaService } from '../prisma/prisma.service';
import { executarComUsuario, type UsuarioDaRequisicao } from '../auth/request-context';

type Handler = (job: Job) => Promise<void>;

/** Vagas simultâneas por tipo. Render usa 1 para não saturar CPU/disco. */
const LIMITES: Partial<Record<JobTipo, number>> = { render: 1 };
const PADRAO_SIMULTANEOS = Number(process.env.JOBS_SIMULTANEOS ?? 2);
/** Histórico mantido por alvo (concluídos/erros antigos são podados). */
const HISTORICO_POR_ALVO = 20;

export const toJobDto = (j: Job): JobDto => ({
  id: j.id,
  tipo: j.tipo as JobTipo,
  alvoId: j.alvoId,
  status: j.status as JobStatus,
  erro: j.erro,
  progresso: j.progresso,
  etapa: j.etapa,
  tentativas: j.tentativas,
  maxTentativas: j.maxTentativas,
  createdAt: j.createdAt.toISOString(),
  updatedAt: j.updatedAt.toISOString(),
});

/**
 * Fila persistida no banco, executada em memória por um pool simples.
 * O estado fica em `Job`, então o usuário continua vendo progresso após
 * recarregar a página ou reiniciar a API. A interface (`enqueue`, `listar`,
 * `retry`) é a mesma que um driver BullMQ usaria.
 */
@Injectable()
export class JobsService implements OnModuleInit {
  private readonly log = new Logger(JobsService.name);
  private readonly handlers = new Map<string, Handler>();
  private readonly fila: { id: string; tipo: string }[] = [];
  private readonly rodandoPorTipo = new Map<string, number>();
  private rodando = 0;

  constructor(private readonly prisma: PrismaService) {}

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
      } else {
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
  private async limparOrfaos(): Promise<void> {
    const [cenas, thumbs, exports, visuais] = await Promise.all([
      this.prisma.scene.findMany({ select: { id: true } }),
      this.prisma.thumbnail.findMany({ select: { id: true } }),
      this.prisma.export.findMany({ select: { id: true } }),
      this.prisma.visualAsset.findMany({ select: { id: true } }),
    ]);
    const grupos: { tipos: JobTipo[]; ids: string[] }[] = [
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

  register(tipo: JobTipo, handler: Handler) {
    this.handlers.set(tipo, handler);
  }

  async enqueue(projectId: string, tipo: JobTipo, alvoId?: string): Promise<Job> {
    const existente = await this.prisma.job.findFirst({
      where: { projectId, tipo, alvoId: alvoId ?? null, status: { in: ['fila', 'executando'] } },
    });
    if (existente) return existente;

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
  async buscar(jobId: string): Promise<Job> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Job não encontrado');
    return job;
  }

  /** Reenfileira um job. O chamador já validou que o projeto é do usuário. */
  async retry(jobId: string): Promise<JobDto> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Job não encontrado');
    const novo = await this.enqueue(job.projectId, job.tipo as JobTipo, job.alvoId ?? undefined);
    return toJobDto(novo);
  }

  /** Progresso ao vivo (0 a 100) + etapa legível. */
  async progresso(jobId: string, progresso: number, etapa?: string): Promise<void> {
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
  async listar(projectId: string, tipos?: JobTipo[]): Promise<JobDto[]> {
    const rows = await this.prisma.job.findMany({
      where: {
        projectId,
        status: { in: ['fila', 'executando', 'erro'] },
        ...(tipos ? { tipo: { in: tipos } } : {}),
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toJobDto);
  }

  private vagasDoTipo(tipo: string): number {
    return LIMITES[tipo as JobTipo] ?? PADRAO_SIMULTANEOS;
  }

  private bombear() {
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

  private async executar(id: string): Promise<void> {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) return;
    const handler = this.handlers.get(job.tipo);
    this.rodandoPorTipo.set(job.tipo, (this.rodandoPorTipo.get(job.tipo) ?? 0) + 1);

    try {
      await this.prisma.job.update({
        where: { id },
        data: { status: 'executando', tentativas: { increment: 1 }, erro: null, progresso: 0 },
      });
      if (!handler) throw new Error(`Sem executor para o tipo "${job.tipo}"`);

      // O job roda fora da requisição: restaura o contexto do dono do projeto.
      const usuario = await this.donoDoProjeto(job.projectId);
      if (!usuario) {
        // Projeto apagado enquanto o job esperava: não há o que executar.
        await this.prisma.job.delete({ where: { id } }).catch(() => undefined);
        return;
      }
      await executarComUsuario(usuario, () => handler(job));

      await this.prisma.job.update({
        where: { id },
        data: { status: 'concluido', progresso: 100, etapa: '' },
      });
    } catch (e) {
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
    } finally {
      const atual = (this.rodandoPorTipo.get(job.tipo) ?? 1) - 1;
      if (atual <= 0) this.rodandoPorTipo.delete(job.tipo);
      else this.rodandoPorTipo.set(job.tipo, atual);
    }
  }

  private async donoDoProjeto(projectId: string): Promise<UsuarioDaRequisicao | null> {
    const projeto = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { user: true },
    });
    if (!projeto) return null;
    return {
      id: projeto.user.id,
      email: projeto.user.email,
      nome: projeto.user.nome,
      papel: projeto.user.papel === 'admin' ? 'admin' : 'usuario',
      sessionId: `job:${projectId}`,
    };
  }
}
