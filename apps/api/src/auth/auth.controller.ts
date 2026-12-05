import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  NOME_COOKIE_SESSAO,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type ForgotPasswordResponse,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
  type SessionResponse,
  type UpdateProfileInput,
  type UserDto,
} from '@yt/shared';
import { ZodValidationPipe } from '../projects/zod-validation.pipe';
import { Limite, Publico } from './decorators';
import { AuthService, type MetaRequisicao } from './auth.service';
import { exigirUsuario, usuarioAtual } from './request-context';

const SESSAO_DIAS = Number(process.env.SESSION_DIAS ?? 7);

function metaDe(req: Request): MetaRequisicao {
  return {
    ip: req.ip ?? req.socket.remoteAddress ?? '',
    userAgent: String(req.headers['user-agent'] ?? ''),
  };
}

function opcoesCookie() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    // Em produção com web e API em subdomínios (app.exemplo.com / api.exemplo.com),
    // defina COOKIE_DOMAIN=.exemplo.com para o Next enxergar a sessão.
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    maxAge: SESSAO_DIAS * 24 * 60 * 60 * 1000,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Limite({ pontos: 10, janelaMs: 60 * 60 * 1000 })
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const { resposta, token } = await this.auth.registrar(body, metaDe(req));
    res.cookie(NOME_COOKIE_SESSAO, token, opcoesCookie());
    return resposta;
  }

  @Publico()
  @Limite({ pontos: 10, janelaMs: 5 * 60 * 1000 })
  @HttpCode(200)
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const { resposta, token } = await this.auth.login(body, metaDe(req));
    res.cookie(NOME_COOKIE_SESSAO, token, opcoesCookie());
    return resposta;
  }

  @Publico()
  @HttpCode(204)
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const usuario = usuarioAtual();
    if (usuario) await this.auth.logout(usuario.sessionId);
    res.clearCookie(NOME_COOKIE_SESSAO, { path: '/' });
  }

  @Get('me')
  me(): Promise<UserDto> {
    return this.auth.me(exigirUsuario().id);
  }

  @Patch('profile')
  atualizarPerfil(
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ): Promise<UserDto> {
    return this.auth.atualizarPerfil(exigirUsuario().id, body);
  }

  @Publico()
  @Limite({ pontos: 5, janelaMs: 15 * 60 * 1000 })
  @HttpCode(200)
  @Post('forgot-password')
  esqueciSenha(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
  ): Promise<ForgotPasswordResponse> {
    return this.auth.esqueciSenha(body.email);
  }

  @Publico()
  @Limite({ pontos: 10, janelaMs: 15 * 60 * 1000 })
  @HttpCode(204)
  @Post('reset-password')
  async redefinirSenha(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
  ): Promise<void> {
    await this.auth.redefinirSenha(body.token, body.senha);
  }

  @HttpCode(204)
  @Post('change-password')
  async alterarSenha(
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
  ): Promise<void> {
    const usuario = exigirUsuario();
    if (!usuario) throw new UnauthorizedException();
    await this.auth.alterarSenha(usuario.id, body.senhaAtual, body.novaSenha, usuario.sessionId);
  }

  @HttpCode(204)
  @Post('logout-all')
  async sairDeTodos(): Promise<void> {
    const usuario = exigirUsuario();
    await this.auth.logoutTodos(usuario.id);
  }
}
