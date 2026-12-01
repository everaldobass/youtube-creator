import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CHAVE_ADMIN, CHAVE_PUBLICO } from './decorators';
import type { UsuarioDaRequisicao } from './request-context';

/** A sessão é resolvida no middleware; aqui só aplicamos a regra de acesso. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const alvos = [contexto.getHandler(), contexto.getClass()];
    const publico = this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos);
    const req = contexto.switchToHttp().getRequest<Request & { usuario?: UsuarioDaRequisicao }>();
    const usuario = req.usuario;

    if (!usuario) {
      if (publico) return true;
      throw new UnauthorizedException('Faça login para continuar.');
    }
    const somenteAdmin = this.reflector.getAllAndOverride<boolean>(CHAVE_ADMIN, alvos);
    if (somenteAdmin && usuario.papel !== 'admin') {
      throw new ForbiddenException('Apenas administradores podem acessar este recurso.');
    }
    return true;
  }
}
