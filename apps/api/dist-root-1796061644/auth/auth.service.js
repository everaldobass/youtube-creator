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
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const senha_1 = require("./senha");
/** Duração da sessão (dias). Renovada a cada uso na metade do caminho. */
const SESSAO_DIAS = Number(process.env.SESSION_DIAS ?? 7);
const RESET_MINUTOS = 30;
const EMAIL_USUARIO_LOCAL = 'local@youtube-creator.app';
let AuthService = AuthService_1 = class AuthService {
    prisma;
    log = new common_1.Logger(AuthService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    toDto(u) {
        return {
            id: u.id,
            nome: u.nome,
            email: u.email,
            papel: u.papel === 'admin' ? 'admin' : 'usuario',
            createdAt: u.createdAt.toISOString(),
        };
    }
    async criarSessao(user, meta) {
        const token = (0, node_crypto_1.randomBytes)(32).toString('base64url');
        const expiraEm = new Date(Date.now() + SESSAO_DIAS * 24 * 60 * 60 * 1000);
        await this.prisma.session.create({
            data: {
                userId: user.id,
                tokenHash: (0, senha_1.hashToken)(token),
                expiraEm,
                ip: meta.ip.slice(0, 60),
                userAgent: meta.userAgent.slice(0, 300),
            },
        });
        // Limpeza oportunista: sessões vencidas/revogadas há mais de 30 dias.
        void this.prisma.session
            .deleteMany({
            where: {
                userId: user.id,
                OR: [
                    { expiraEm: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
                    { revogadaEm: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
                ],
            },
        })
            .catch(() => undefined);
        return { resposta: { user: this.toDto(user), expiraEm: expiraEm.toISOString() }, token };
    }
    /**
     * Cadastro. O primeiro usuário herda o antigo "usuário local" (mantendo os
     * projetos que já existiam) e vira administrador.
     */
    async registrar(input, meta) {
        const email = input.email.toLowerCase();
        const senhaHash = await (0, senha_1.hashSenha)(input.senha);
        const legado = await this.prisma.user.findUnique({ where: { email: EMAIL_USUARIO_LOCAL } });
        const totalUsuarios = await this.prisma.user.count();
        // Só "reivindica" o usuário legado se ele nunca teve senha (MVP antigo).
        if (legado && !legado.senhaHash && totalUsuarios === 1) {
            const existente = await this.prisma.user.findUnique({ where: { email } });
            if (existente)
                throw new common_1.ConflictException('Já existe uma conta com este e-mail.');
            const atualizado = await this.prisma.user.update({
                where: { id: legado.id },
                data: { email, nome: input.nome, senhaHash, papel: 'admin' },
            });
            this.log.log(`Conta legada migrada para ${email} (admin).`);
            return this.criarSessao(atualizado, meta);
        }
        const existente = await this.prisma.user.findUnique({ where: { email } });
        if (existente)
            throw new common_1.ConflictException('Já existe uma conta com este e-mail.');
        const user = await this.prisma.user.create({
            data: {
                email,
                nome: input.nome,
                senhaHash,
                papel: totalUsuarios === 0 ? 'admin' : 'usuario',
            },
        });
        return this.criarSessao(user, meta);
    }
    async login(input, meta) {
        const user = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
        // Mensagem genérica: não revela se o e-mail existe.
        const credencialInvalida = new common_1.UnauthorizedException('E-mail ou senha incorretos.');
        if (!user || !user.senhaHash)
            throw credencialInvalida;
        if (!user.ativo)
            throw new common_1.UnauthorizedException('Esta conta está desativada.');
        const ok = await (0, senha_1.verificarSenha)(input.senha, user.senhaHash);
        if (!ok)
            throw credencialInvalida;
        return this.criarSessao(user, meta);
    }
    async logout(sessionId) {
        await this.prisma.session
            .update({ where: { id: sessionId }, data: { revogadaEm: new Date() } })
            .catch(() => undefined);
    }
    async logoutTodos(userId, excetoSessionId) {
        await this.prisma.session.updateMany({
            where: { userId, revogadaEm: null, ...(excetoSessionId ? { id: { not: excetoSessionId } } : {}) },
            data: { revogadaEm: new Date() },
        });
    }
    /** Valida o token opaco da sessão e devolve o usuário (usado no middleware). */
    async sessaoPorToken(token) {
        const sessao = await this.prisma.session.findUnique({
            where: { tokenHash: (0, senha_1.hashToken)(token) },
            include: { user: true },
        });
        if (!sessao)
            return null;
        if (sessao.revogadaEm)
            return null;
        if (sessao.expiraEm.getTime() <= Date.now())
            return null;
        if (!sessao.user.ativo)
            return null;
        // Renova o "último uso" no máximo a cada 10 minutos para não escrever a cada request.
        if (Date.now() - sessao.ultimoUso.getTime() > 10 * 60 * 1000) {
            void this.prisma.session
                .update({ where: { id: sessao.id }, data: { ultimoUso: new Date() } })
                .catch(() => undefined);
        }
        return {
            id: sessao.user.id,
            email: sessao.user.email,
            nome: sessao.user.nome,
            papel: sessao.user.papel === 'admin' ? 'admin' : 'usuario',
            sessionId: sessao.id,
        };
    }
    async me(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new common_1.UnauthorizedException('Sessão inválida.');
        return this.toDto(user);
    }
    /**
     * Gera um token de redefinição. Em produção o token deve ser enviado por
     * e-mail; sem provedor configurado ele é registrado no log do servidor.
     */
    async esqueciSenha(email) {
        const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
        if (!user)
            return { enviado: true };
        const token = (0, node_crypto_1.randomBytes)(32).toString('base64url');
        await this.prisma.passwordReset.create({
            data: {
                userId: user.id,
                tokenHash: (0, senha_1.hashToken)(token),
                expiraEm: new Date(Date.now() + RESET_MINUTOS * 60 * 1000),
            },
        });
        const emDev = process.env.NODE_ENV !== 'production';
        if (emDev) {
            this.log.warn(`Token de redefinição para ${user.email}: ${token}`);
            return { enviado: true, token };
        }
        // TODO(produção): integrar provedor de e-mail (SMTP/Resend) e enviar o link.
        this.log.log(`Redefinição solicitada para ${user.email} (envio de e-mail pendente).`);
        return { enviado: true };
    }
    async redefinirSenha(token, novaSenha) {
        const reset = await this.prisma.passwordReset.findUnique({
            where: { tokenHash: (0, senha_1.hashToken)(token) },
        });
        if (!reset || reset.usadoEm || reset.expiraEm.getTime() <= Date.now()) {
            throw new common_1.BadRequestException('Link de redefinição inválido ou expirado.');
        }
        const senhaHash = await (0, senha_1.hashSenha)(novaSenha);
        await this.prisma.$transaction([
            this.prisma.user.update({ where: { id: reset.userId }, data: { senhaHash } }),
            this.prisma.passwordReset.update({ where: { id: reset.id }, data: { usadoEm: new Date() } }),
            this.prisma.session.updateMany({
                where: { userId: reset.userId, revogadaEm: null },
                data: { revogadaEm: new Date() },
            }),
        ]);
    }
    async alterarSenha(userId, senhaAtual, novaSenha, sessionId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new common_1.NotFoundException('Usuário não encontrado.');
        const ok = await (0, senha_1.verificarSenha)(senhaAtual, user.senhaHash);
        if (!ok)
            throw new common_1.BadRequestException('A senha atual está incorreta.');
        await this.prisma.user.update({
            where: { id: userId },
            data: { senhaHash: await (0, senha_1.hashSenha)(novaSenha) },
        });
        await this.logoutTodos(userId, sessionId);
    }
    async atualizarPerfil(userId, input) {
        const user = await this.prisma.user.update({
            where: { id: userId },
            data: { nome: input.nome },
        });
        return this.toDto(user);
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuthService);
