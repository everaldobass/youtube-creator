import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AtualizarPlaylistInput,
  CriarPlaylistInput,
  PlaylistDto,
} from '@yt/shared';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Playlists: agrupamento de vídeos do próprio usuário.
 * Toda consulta filtra pelo dono, então um usuário nunca vê a playlist de outro.
 */
@Injectable()
export class PlaylistsService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(p: {
    id: string;
    nome: string;
    descricao: string;
    createdAt: Date;
    updatedAt: Date;
    _count?: { projects: number };
  }): PlaylistDto {
    return {
      id: p.id,
      nome: p.nome,
      descricao: p.descricao,
      videos: p._count?.projects ?? 0,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  /** Lista as playlists do usuário, da mais antiga para a mais nova. */
  async listar(): Promise<PlaylistDto[]> {
    const userId = this.prisma.usuarioAtualId();
    const rows = await this.prisma.playlist.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { projects: true } } },
    });
    return rows.map((p) => this.toDto(p));
  }

  async obter(id: string): Promise<PlaylistDto> {
    const userId = this.prisma.usuarioAtualId();
    const row = await this.prisma.playlist.findFirst({
      where: { id, userId },
      include: { _count: { select: { projects: true } } },
    });
    if (!row) throw new NotFoundException('Playlist não encontrada.');
    return this.toDto(row);
  }

  async criar(input: CriarPlaylistInput): Promise<PlaylistDto> {
    const userId = this.prisma.usuarioAtualId();
    const nome = input.nome;
    const duplicada = await this.prisma.playlist.findFirst({ where: { userId, nome } });
    if (duplicada) throw new ConflictException('Já existe uma playlist com este nome.');

    const row = await this.prisma.playlist.create({
      data: { userId, nome, descricao: input.descricao },
      include: { _count: { select: { projects: true } } },
    });
    return this.toDto(row);
  }

  async atualizar(id: string, input: AtualizarPlaylistInput): Promise<PlaylistDto> {
    const userId = this.prisma.usuarioAtualId();
    const atual = await this.prisma.playlist.findFirst({ where: { id, userId } });
    if (!atual) throw new NotFoundException('Playlist não encontrada.');

    if (input.nome && input.nome !== atual.nome) {
      const duplicada = await this.prisma.playlist.findFirst({
        where: { userId, nome: input.nome, id: { not: id } },
      });
      if (duplicada) throw new ConflictException('Já existe uma playlist com este nome.');
    }

    const row = await this.prisma.playlist.update({
      where: { id },
      data: {
        ...(input.nome !== undefined ? { nome: input.nome } : {}),
        ...(input.descricao !== undefined ? { descricao: input.descricao } : {}),
      },
      include: { _count: { select: { projects: true } } },
    });
    return this.toDto(row);
  }

  /**
   * Apaga a playlist. Os vídeos **não** são apagados: eles ficam sem playlist
   * (a relação usa SetNull) e continuam na tela "Meus vídeos".
   */
  async remover(id: string): Promise<void> {
    const userId = this.prisma.usuarioAtualId();
    const atual = await this.prisma.playlist.findFirst({ where: { id, userId } });
    if (!atual) throw new NotFoundException('Playlist não encontrada.');
    await this.prisma.playlist.delete({ where: { id } });
  }

  /**
   * Confere se a playlist pertence ao usuário. Usado ao atribuir um vídeo:
   * sem esta checagem, daria para colocar o vídeo na playlist de outra pessoa.
   */
  async exigirDoUsuario(id: string): Promise<void> {
    const userId = this.prisma.usuarioAtualId();
    const existe = await this.prisma.playlist.findFirst({ where: { id, userId } });
    if (!existe) throw new BadRequestException('Playlist inválida.');
  }
}
