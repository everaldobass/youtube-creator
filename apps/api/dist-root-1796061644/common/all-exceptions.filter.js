"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AllExceptionsFilter = void 0;
const common_1 = require("@nestjs/common");
/**
 * Filtro global: registra o detalhe técnico no log e devolve ao cliente apenas
 * mensagens de exceções HTTP intencionais. Erros inesperados viram 500 genérico
 * (sem stack, SQL, caminho de arquivo ou stderr do FFmpeg).
 */
let AllExceptionsFilter = class AllExceptionsFilter {
    log = new common_1.Logger('HTTP');
    catch(excecao, host) {
        const ctx = host.switchToHttp();
        const res = ctx.getResponse();
        const req = ctx.getRequest();
        const status = excecao instanceof common_1.HttpException
            ? excecao.getStatus()
            : common_1.HttpStatus.INTERNAL_SERVER_ERROR;
        if (status >= 500) {
            const detalhe = excecao instanceof Error ? excecao.stack ?? excecao.message : String(excecao);
            this.log.error(`${req.method} ${req.originalUrl} → ${status}: ${detalhe}`);
        }
        if (res.headersSent)
            return;
        if (excecao instanceof common_1.HttpException) {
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
};
exports.AllExceptionsFilter = AllExceptionsFilter;
exports.AllExceptionsFilter = AllExceptionsFilter = __decorate([
    (0, common_1.Catch)()
], AllExceptionsFilter);
