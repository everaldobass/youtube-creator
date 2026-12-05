import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Filtro global: registra o detalhe técnico no log e devolve ao cliente apenas
 * mensagens de exceções HTTP intencionais. Erros inesperados viram 500 genérico
 * (sem stack, SQL, caminho de arquivo ou stderr do FFmpeg).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('HTTP');

  catch(excecao: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const status =
      excecao instanceof HttpException
        ? excecao.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= 500) {
      const detalhe = excecao instanceof Error ? excecao.stack ?? excecao.message : String(excecao);
      this.log.error(`${req.method} ${req.originalUrl} → ${status}: ${detalhe}`);
    }

    if (res.headersSent) return;

    if (excecao instanceof HttpException) {
      const corpo = excecao.getResponse();
      if (typeof corpo === 'string') {
        res.status(status).json({ statusCode: status, message: corpo });
        return;
      }
      res.status(status).json(corpo);
      return;
    }

    res.status(status).json({
      statusCode: status,
      message: 'Erro interno. Tente de novo; se persistir, avise o suporte.',
    });
  }
}
