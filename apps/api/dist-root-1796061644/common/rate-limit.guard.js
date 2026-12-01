"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RateLimitGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const decorators_1 = require("../auth/decorators");
/** Limite padrão por IP: 300 requisições por minuto. */
const PADRAO = { pontos: 300, janelaMs: 60 * 1000 };
/**
 * Rate limiting em memória (uma instância). Para múltiplas réplicas, trocar por
 * Redis mantendo esta interface — o restante do código não muda.
 */
let RateLimitGuard = class RateLimitGuard {
    reflector;
    janelas = new Map();
    limpeza;
    constructor(reflector) {
        this.reflector = reflector;
        this.limpeza = setInterval(() => this.expurgar(), 60 * 1000);
        this.limpeza.unref?.();
    }
    onModuleDestroy() {
        clearInterval(this.limpeza);
    }
    expurgar() {
        const agora = Date.now();
        for (const [chave, janela] of this.janelas) {
            if (janela.reiniciaEm <= agora)
                this.janelas.delete(chave);
        }
    }
    canActivate(contexto) {
        const req = contexto.switchToHttp().getRequest();
        const opcoes = this.reflector.getAllAndOverride(decorators_1.CHAVE_LIMITE, [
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
            throw new common_1.HttpException(`Muitas requisições. Tente de novo em ${segundos}s.`, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        return true;
    }
};
exports.RateLimitGuard = RateLimitGuard;
exports.RateLimitGuard = RateLimitGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], RateLimitGuard);
