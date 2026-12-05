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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const decorators_1 = require("./decorators");
const auth_service_1 = require("./auth.service");
const request_context_1 = require("./request-context");
const SESSAO_DIAS = Number(process.env.SESSION_DIAS ?? 7);
function metaDe(req) {
    return {
        ip: req.ip ?? req.socket.remoteAddress ?? '',
        userAgent: String(req.headers['user-agent'] ?? ''),
    };
}
function opcoesCookie() {
    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        // Em produção com web e API em subdomínios (app.exemplo.com / api.exemplo.com),
        // defina COOKIE_DOMAIN=.exemplo.com para o Next enxergar a sessão.
        ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
        maxAge: SESSAO_DIAS * 24 * 60 * 60 * 1000,
    };
}
let AuthController = class AuthController {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    async register(body, req, res) {
        const { resposta, token } = await this.auth.registrar(body, metaDe(req));
        res.cookie(shared_1.NOME_COOKIE_SESSAO, token, opcoesCookie());
        return resposta;
    }
    async login(body, req, res) {
        const { resposta, token } = await this.auth.login(body, metaDe(req));
        res.cookie(shared_1.NOME_COOKIE_SESSAO, token, opcoesCookie());
        return resposta;
    }
    async logout(req, res) {
        const usuario = (0, request_context_1.usuarioAtual)();
        if (usuario)
            await this.auth.logout(usuario.sessionId);
        res.clearCookie(shared_1.NOME_COOKIE_SESSAO, { path: '/' });
    }
    me() {
        return this.auth.me((0, request_context_1.exigirUsuario)().id);
    }
    atualizarPerfil(body) {
        return this.auth.atualizarPerfil((0, request_context_1.exigirUsuario)().id, body);
    }
    esqueciSenha(body) {
        return this.auth.esqueciSenha(body.email);
    }
    async redefinirSenha(body) {
        await this.auth.redefinirSenha(body.token, body.senha);
    }
    async alterarSenha(body) {
        const usuario = (0, request_context_1.exigirUsuario)();
        if (!usuario)
            throw new common_1.UnauthorizedException();
        await this.auth.alterarSenha(usuario.id, body.senhaAtual, body.novaSenha, usuario.sessionId);
    }
    async sairDeTodos() {
        const usuario = (0, request_context_1.exigirUsuario)();
        await this.auth.logoutTodos(usuario.id);
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, decorators_1.Publico)(),
    (0, decorators_1.Limite)({ pontos: 10, janelaMs: 60 * 60 * 1000 }),
    (0, common_1.Post)('register'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.registerSchema))),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, decorators_1.Publico)(),
    (0, decorators_1.Limite)({ pontos: 10, janelaMs: 5 * 60 * 1000 }),
    (0, common_1.HttpCode)(200),
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.loginSchema))),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, decorators_1.Publico)(),
    (0, common_1.HttpCode)(204),
    (0, common_1.Post)('logout'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Get)('me'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "me", null);
__decorate([
    (0, common_1.Patch)('profile'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.updateProfileSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "atualizarPerfil", null);
__decorate([
    (0, decorators_1.Publico)(),
    (0, decorators_1.Limite)({ pontos: 5, janelaMs: 15 * 60 * 1000 }),
    (0, common_1.HttpCode)(200),
    (0, common_1.Post)('forgot-password'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.forgotPasswordSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "esqueciSenha", null);
__decorate([
    (0, decorators_1.Publico)(),
    (0, decorators_1.Limite)({ pontos: 10, janelaMs: 15 * 60 * 1000 }),
    (0, common_1.HttpCode)(204),
    (0, common_1.Post)('reset-password'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.resetPasswordSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "redefinirSenha", null);
__decorate([
    (0, common_1.HttpCode)(204),
    (0, common_1.Post)('change-password'),
    __param(0, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.changePasswordSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "alterarSenha", null);
__decorate([
    (0, common_1.HttpCode)(204),
    (0, common_1.Post)('logout-all'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "sairDeTodos", null);
exports.AuthController = AuthController = __decorate([
    (0, swagger_1.ApiTags)('auth'),
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
