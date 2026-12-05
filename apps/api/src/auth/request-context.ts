import { AsyncLocalStorage } from 'node:async_hooks';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Papel } from '@yt/shared';

export interface UsuarioDaRequisicao {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
  sessionId: string;
}

interface Contexto {
  usuario: UsuarioDaRequisicao | null;
}

const storage = new AsyncLocalStorage<Contexto>();

/**
 * Executa o restante da requisição dentro de um contexto com o usuário autenticado.
 * É o que permite que services profundos validem o dono do projeto sem
 * precisar repassar `userId` por todos os parâmetros.
 */
export function executarComUsuario<T>(usuario: UsuarioDaRequisicao | null, fn: () => T): T {
  return storage.run({ usuario }, fn);
}

export function usuarioAtual(): UsuarioDaRequisicao | null {
  return storage.getStore()?.usuario ?? null;
}

/** Usuário autenticado ou 401. Usado por todo service que toca dados de projeto. */
export function exigirUsuario(): UsuarioDaRequisicao {
  const usuario = usuarioAtual();
  if (!usuario) {
    throw new UnauthorizedException('Faça login para continuar.');
  }
  return usuario;
}

export function exigirAdmin(): UsuarioDaRequisicao {
  const usuario = exigirUsuario();
  if (usuario.papel !== 'admin') {
    throw new ForbiddenException('Apenas administradores podem acessar este recurso.');
  }
  return usuario;
}
