import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AtualizarUsuarioInput,
  CriarUsuarioInput,
  ListarUsuariosInput,
  UsuarioAdminDto,
  UsuariosListaDto,
} from '@yt/shared';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_DRIVER, StorageDriver } from '../storage/storage.service';
import { hashSenha } from '../auth/senha';

/** Usuário do banco com as contagens que a tela mostra. */
type UserComContagens = {
  id: string;
  nome: string;
  email: string;
  papel: string;
  ativo: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { projects: number };
};

/**
 * Administração de usuários (CRUD).
 * Só administradores chegam aqui — a proteção fica no controller (@SomenteAdmin).
 * O service ainda confere as regras que dependem do estado do banco
 * (último admin, sessão do próprio administrador).
 */
@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  private async contarSessoesAtivas(userIds: string[]): Promise<Map<string, number>> {
    if (userIds.length === 0) return new Map();
    const sessoes = await this.prisma.session.groupBy({
      by: ['userId'],
      where: {
        userId: { in: userIds },
        revogadaEm: null,
        expiraEm: { gt: new Date() },
      },
      _count: { _all: true },
    });
    return new Map(sessoes.map((s) => [s.userId, s._count._all]));
  }

  private toDto(
    u: UserComContagens,
    sessoesAtivas: number,
  ): UsuarioAdminDto {
    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      papel: u.papel === 'admin' ? 'admin' : 'usuario',
      ativo: u.ativo,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      projetos: u._count.projects,
      sessoesAtivas,
    };
  }

  /** Lista com busca por nome/e-mail e filtros por papel e situação. */
  async listar(filtros: ListarUsuariosInput): Promise<UsuariosListaDto> {
    const where: Record<string, unknown> = {};
    if (filtros.busca) {
      // O SQLite não tem busca sem acento/case; o `contains` do Prisma resolve.
      where.OR = [
        { nome: { contains: filtros.busca } },
        { email: { contains: filtros.busca } },
      ];
    }
    if (filtros.papel) where.papel = filtros.papel;
    if (filtros.ativo !== undefined) where.ativo = filtros.ativo === 'true';

    const [users, total, sessoes] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ papel: 'asc' }, { createdAt: 'desc' }],
        include: { _count: { select: { projects: true } } },
      }),
      this.prisma.user.count({ where }),
      this.contarSessoesAtivas(
        (await this.prisma.user.findMany({ where, select: { id: true } })).map((u) => u.id),
      ),
    ]);

    return {
      usuarios: users.map((u) => this.toDto(u, sessoes.get(u.id) ?? 0)),
      total,
    };
  }

  async obter(id: string): Promise<UsuarioAdminDto> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const sessoes = await this.contarSessoesAtivas([user.id]);
    return this.toDto(user, sessoes.get(user.id) ?? 0);
  }

  /** Cria uma conta (admin pode criar admins). A senha nunca é guardada em claro. */
  async criar(input: CriarUsuarioInput): Promise<UsuarioAdminDto> {
    const email = input.email.toLowerCase();
    const existente = await this.prisma.user.findUnique({ where: { email } });
    if (existente) throw new ConflictException('Já existe uma conta com este e-mail.');

    const user = await this.prisma.user.create({
      data: {
        email,
        nome: input.nome,
        senhaHash: await hashSenha(input.senha),
        papel: input.papel,
        ativo: input.ativo,
      },
      include: { _count: { select: { projects: true } } },
    });
    return this.toDto(user, 0);
  }

  /**
   * Edita um usuário. Trocar a senha, o papel ou desativar a conta revoga as
   * sessões do usuário — assim a mudança vale na próxima requisição.
   */
  async atualizar(
    id: string,
    input: AtualizarUsuarioInput,
    adminId: string,
  ): Promise<UsuarioAdminDto> {
    const atual = await this.prisma.user.findUnique({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário não encontrado.');

    // O administrador não pode se rebaixar nem se desativar: ficaria sem gestão.
    if (id === adminId) {
      if (input.papel && input.papel !== 'admin') {
        throw new BadRequestException('Você não pode remover o próprio papel de administrador.');
      }
      if (input.ativo === false) {
        throw new BadRequestException('Você não pode desativar a própria conta.');
      }
    }

    // Não pode ficar nenhum administrador ativo no sistema.
    const perdeAdmin =
      (input.papel === 'usuario' && atual.papel === 'admin') || input.ativo === false;
    if (perdeAdmin && atual.papel === 'admin' && atual.ativo) {
      const outros = await this.prisma.user.count({
        where: { papel: 'admin', ativo: true, id: { not: id } },
      });
      if (outros === 0) {
        throw new BadRequestException(
          'Este é o último administrador ativo. Promova outro usuário antes de rebaixar ou desativar.',
        );
      }
    }

    if (input.email && input.email.toLowerCase() !== atual.email) {
      const duplicado = await this.prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
      });
      if (duplicado) throw new ConflictException('Já existe uma conta com este e-mail.');
    }

    const dados: Record<string, unknown> = {};
    if (input.nome !== undefined) dados.nome = input.nome;
    if (input.email !== undefined) dados.email = input.email.toLowerCase();
    if (input.papel !== undefined) dados.papel = input.papel;
    if (input.ativo !== undefined) dados.ativo = input.ativo;
    if (input.senha !== undefined) dados.senhaHash = await hashSenha(input.senha);

    const user = await this.prisma.user.update({
      where: { id },
      data: dados,
      include: { _count: { select: { projects: true } } },
    });

    // Senha/papel/situação mudaram: as sessões antigas não podem continuar valendo.
    if (input.senha !== undefined || input.papel !== undefined || input.ativo !== undefined) {
      await this.prisma.session.updateMany({
        where: { userId: id, revogadaEm: null },
        data: { revogadaEm: new Date() },
      });
    }

    return this.toDto(user, 0);
  }

  /**
   * Exclui a conta e tudo que pertence a ela (projetos e arquivos).
   * O administrador não pode se excluir, e o último admin ativo fica protegido.
   */
  async remover(id: string, adminId: string): Promise<void> {
    if (id === adminId) {
      throw new BadRequestException('Você não pode excluir a própria conta.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    if (user.papel === 'admin' && user.ativo) {
      const outros = await this.prisma.user.count({
        where: { papel: 'admin', ativo: true, id: { not: id } },
      });
      if (outros === 0) {
        throw new BadRequestException(
          'Este é o último administrador ativo. Promova outro usuário antes de excluir.',
        );
      }
    }

    // Os projetos são apagados antes: o banco não apaga a conta em cascata
    // (a relação com projeto é obrigatória) e os arquivos ficam no storage.
    const projetos = await this.prisma.project.findMany({
      where: { userId: id },
      select: { id: true },
    });
    if (projetos.length > 0) {
      await this.prisma.project.deleteMany({ where: { userId: id } });
      for (const p of projetos) {
        await this.storage.removePrefix(`projects/${p.id}`).catch(() => undefined);
      }
    }

    await this.prisma.user.delete({ where: { id } });
  }

  /** Revoga todas as sessões de um usuário (usado pelo botão "sair de todos"). */
  async revogarSessoes(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    await this.prisma.session.updateMany({
      where: { userId: id, revogadaEm: null },
      data: { revogadaEm: new Date() },
    });
  }
}
