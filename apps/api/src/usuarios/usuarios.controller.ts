import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  atualizarUsuarioSchema,
  AtualizarUsuarioInput,
  criarUsuarioSchema,
  CriarUsuarioInput,
  listarUsuariosSchema,
  ListarUsuariosInput,
  UsuarioAdminDto,
  UsuariosListaDto,
} from '@yt/shared';
import { SomenteAdmin } from '../auth/decorators';
import { exigirUsuario } from '../auth/request-context';
import { ZodValidationPipe } from '../projects/zod-validation.pipe';
import { UsuariosService } from './usuarios.service';

/**
 * CRUD de usuários. Todas as rotas exigem papel de administrador:
 * a guarda global do app cuida da sessão, o @SomenteAdmin cuida do papel.
 */
@ApiTags('usuários')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @SomenteAdmin()
  @Get()
  listar(
    @Query(new ZodValidationPipe(listarUsuariosSchema)) query: ListarUsuariosInput,
  ): Promise<UsuariosListaDto> {
    return this.usuarios.listar(query);
  }

  @SomenteAdmin()
  @Get(':id')
  obter(@Param('id') id: string): Promise<UsuarioAdminDto> {
    return this.usuarios.obter(id);
  }

  @SomenteAdmin()
  @Post()
  criar(
    @Body(new ZodValidationPipe(criarUsuarioSchema)) body: CriarUsuarioInput,
  ): Promise<UsuarioAdminDto> {
    return this.usuarios.criar(body);
  }

  @SomenteAdmin()
  @Patch(':id')
  atualizar(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(atualizarUsuarioSchema)) body: AtualizarUsuarioInput,
  ): Promise<UsuarioAdminDto> {
    return this.usuarios.atualizar(id, body, exigirUsuario().id);
  }

  /** Sai de todas as sessões do usuário (a conta continua existindo). */
  @SomenteAdmin()
  @HttpCode(204)
  @Post(':id/sessoes/revogar')
  revogarSessoes(@Param('id') id: string): Promise<void> {
    return this.usuarios.revogarSessoes(id);
  }

  @SomenteAdmin()
  @HttpCode(204)
  @Delete(':id')
  remover(@Param('id') id: string): Promise<void> {
    return this.usuarios.remover(id, exigirUsuario().id);
  }
}
