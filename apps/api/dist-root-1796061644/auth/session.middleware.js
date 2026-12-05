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
exports.SessionMiddleware = void 0;
exports.tokenDaRequisicao = tokenDaRequisicao;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const auth_service_1 = require("./auth.service");
const request_context_1 = require("./request-context");
function lerCookie(cabecalho, nome) {
    if (!cabecalho)
        return null;
    for (const parte of cabecalho.split(';')) {
        const indice = parte.indexOf('=');
        if (indice === -1)
            continue;
        if (parte.slice(0, indice).trim() === nome) {
            return decodeURIComponent(parte.slice(indice + 1).trim());
        }
    }
    return null;
}
function tokenDaRequisicao(req) {
    const autorizacao = req.headers.authorization;
    if (autorizacao?.startsWith('Bearer '))
        return autorizacao.slice(7).trim() || null;
    return lerCookie(req.headers.cookie, shared_1.NOME_COOKIE_SESSAO);
}
/**
 * Resolve a sessão e envolve o restante da requisição num contexto com o usuário.
 * O contexto (AsyncLocalStorage) é o que permite validar o dono dos dados nos
 * services sem repassar `userId` em cada assinatura.
 */
let SessionMiddleware = class SessionMiddleware {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    async use(req, _res, next) {
        const token = tokenDaRequisicao(req);
        let usuario = null;
        if (token) {
            try {
                usuario = await this.auth.sessaoPorToken(token);
            }
            catch {
                usuario = null;
            }
        }
        req.usuario = usuario ?? undefined;
        (0, request_context_1.executarComUsuario)(usuario, () => next());
    }
};
exports.SessionMiddleware = SessionMiddleware;
exports.SessionMiddleware = SessionMiddleware = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], SessionMiddleware);
