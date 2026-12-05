import { SetMetadata } from '@nestjs/common';

export const CHAVE_PUBLICO = 'auth:publico';
export const CHAVE_ADMIN = 'auth:admin';
export const CHAVE_LIMITE = 'auth:limite';

/** Rota acessível sem sessão (login, cadastro, recuperação de senha, health). */
export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

/** Rota restrita a administradores. */
export const SomenteAdmin = () => SetMetadata(CHAVE_ADMIN, true);

export interface OpcoesLimite {
  /** Requisições permitidas na janela. */
  pontos: number;
  /** Tamanho da janela em milissegundos. */
  janelaMs: number;
}

/** Limite de requisições por IP (e por sessão, quando autenticado). */
export const Limite = (opcoes: OpcoesLimite) => SetMetadata(CHAVE_LIMITE, opcoes);
