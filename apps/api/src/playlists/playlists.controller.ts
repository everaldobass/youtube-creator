import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  atualizarPlaylistSchema,
  AtualizarPlaylistInput,
  criarPlaylistSchema,
  CriarPlaylistInput,
  PlaylistDto,
} from '@yt/shared';
import { ZodValidationPipe } from '../projects/zod-validation.pipe';
import { PlaylistsService } from './playlists.service';

@ApiTags('playlists')
@Controller('playlists')
export class PlaylistsController {
  constructor(private readonly playlists: PlaylistsService) {}

  @Get()
  listar(): Promise<PlaylistDto[]> {
    return this.playlists.listar();
  }

  @Get(':id')
  obter(@Param('id') id: string): Promise<PlaylistDto> {
    return this.playlists.obter(id);
  }

  @Post()
  criar(
    @Body(new ZodValidationPipe(criarPlaylistSchema)) body: CriarPlaylistInput,
  ): Promise<PlaylistDto> {
    return this.playlists.criar(body);
  }

  @Patch(':id')
  atualizar(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(atualizarPlaylistSchema)) body: AtualizarPlaylistInput,
  ): Promise<PlaylistDto> {
    return this.playlists.atualizar(id, body);
  }

  /** Apaga a playlist; os vídeos dela continuam existindo, sem playlist. */
  @Delete(':id')
  @HttpCode(204)
  async remover(@Param('id') id: string): Promise<void> {
    await this.playlists.remover(id);
  }
}
