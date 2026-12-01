import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { NOME_COOKIE_SESSAO } from '@yt/shared';
import { AuthService } from './auth.service';
import { executarComUsuario, type UsuarioDaRequisicao } from './request-context';

function lerCookie(cabecalho: string | undefined, nome: string): string | null {
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(';')) {
    const indice = parte.indexOf('=');
    if (indice === -1) continue;
    if (parte.slice(0, indice).trim() === nome) {
      return decodeURIComponent(parte.slice(indice + 1).trim());
    }
  }
  return null;
}

export function tokenDaRequisicao(req: Request): string | null {
  const autorizacao = req.headers.authorization;
  if (autorizacao?.startsWith('Bearer ')) return autorizacao.slice(7).trim() || null;
  return lerCookie(req.headers.cookie, NOME_COOKIE_SESSAO);
}

/**
 * Resolve a sessão e envolve o restante da requisição num contexto com o usuário.
 * O contexto (AsyncLocalStorage) é o que permite validar o dono dos dados nos
 * services sem repassar `userId` em cada assinatura.
 */
@Injectable()
export class SessionMiddleware implements NestMiddleware {
  constructor(private readonly auth: AuthService) {}

  async use(
    req: Request & { usuario?: UsuarioDaRequisicao },
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const token = tokenDaRequisicao(req);
    let usuario: UsuarioDaRequisicao | null = null;
    if (token) {
      try {
        usuario = await this.auth.sessaoPorToken(token);
      } catch {
        usuario = null;
      }
    }
    req.usuario = usuario ?? undefined;
    executarComUsuario(usuario, () => next());
  }
}
