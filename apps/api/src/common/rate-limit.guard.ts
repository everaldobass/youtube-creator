import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CHAVE_LIMITE, type OpcoesLimite } from '../auth/decorators';
import type { UsuarioDaRequisicao } from '../auth/request-context';

/** Limite padrão por IP: 300 requisições por minuto. */
const PADRAO: OpcoesLimite = { pontos: 300, janelaMs: 60 * 1000 };

interface Janela {
  usados: number;
  reiniciaEm: number;
}

/**
 * Rate limiting em memória (uma instância). Para múltiplas réplicas, trocar por
 * Redis mantendo esta interface — o restante do código não muda.
 */
@Injectable()
export class RateLimitGuard implements CanActivate, OnModuleDestroy {
  private readonly janelas = new Map<string, Janela>();
  private readonly limpeza: NodeJS.Timeout;

  constructor(private readonly reflector: Reflector) {
    this.limpeza = setInterval(() => this.expurgar(), 60 * 1000);
    this.limpeza.unref?.();
  }

  onModuleDestroy() {
    clearInterval(this.limpeza);
  }

  private expurgar() {
    const agora = Date.now();
    for (const [chave, janela] of this.janelas) {
      if (janela.reiniciaEm <= agora) this.janelas.delete(chave);
    }
  }

  canActivate(contexto: ExecutionContext): boolean {
    const req = contexto.switchToHttp().getRequest<Request & { usuario?: UsuarioDaRequisicao }>();
    const opcoes =
      this.reflector.getAllAndOverride<OpcoesLimite>(CHAVE_LIMITE, [
        contexto.getHandler(),
        contexto.getClass(),
      ]) ?? PADRAO;

    const ip = req.ip ?? req.socket.remoteAddress ?? 'desconhecido';
    const identidade = req.usuario?.id ?? 'anon';
    const rota = `${contexto.getClass().name}.${contexto.getHandler().name}`;
    const chave = `${ip}|${identidade}|${rota}`;
    const agora = Date.now();

    const janela = this.janelas.get(chave);
    if (!janela || janela.reiniciaEm <= agora) {
      this.janelas.set(chave, { usados: 1, reiniciaEm: agora + opcoes.janelaMs });
      return true;
    }
    janela.usados += 1;
    if (janela.usados > opcoes.pontos) {
      const segundos = Math.ceil((janela.reiniciaEm - agora) / 1000);
      throw new HttpException(
        `Muitas requisições. Tente de novo em ${segundos}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
