import { Body, Controller, ForbiddenException, HttpCode, HttpStatus, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import { requestMeta } from '../common/request-meta.util';
import { RequestWithTenant } from '../common/types/request-with-tenant';
import { EmailVerificationService } from '../email/email-verification.service';
import { AuthService, TokenPair } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Roles } from './decorators/roles.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuthenticatedUser } from './types/authenticated-user';

const REFRESH_COOKIE_NAME = process.env.REFRESH_COOKIE_NAME ?? 'pizza_refresh';
const REFRESH_COOKIE_PATH = '/v1/auth';

function refreshCookieOptions(expires?: Date): CookieOptions {
  // Em producao o frontend (Vercel) e a API (Render) vivem em dominios registraveis
  // diferentes -- SameSite=Strict/Lax nunca envia o cookie num fetch cross-site, entao
  // o refresh falha silenciosamente e a sessao cai a qualquer reload. SameSite=None
  // exige Secure=true, que ja fica true em producao pelo mesmo flag.
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'strict',
    path: REFRESH_COOKIE_PATH,
    expires,
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  // Sprint 39 -- so' o throttler "authLogin" se aplica aqui (ver auth.module.ts pro
  // porque dos 2 nomes/limites separados).
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ authRefresh: true })
  async login(@Body() dto: LoginDto, @Req() req: RequestWithTenant, @Res({ passthrough: true }) res: Response) {
    const user = await this.authService.validateCredentials(dto, requestMeta(req));
    const tokens = await this.authService.issueTokens(user);
    this.setRefreshCookie(res, tokens);
    return { accessToken: tokens.accessToken, user };
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ authLogin: true })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const user = await this.authService.register(dto);
    const tokens = await this.authService.issueTokens(user);
    this.setRefreshCookie(res, tokens);
    return { accessToken: tokens.accessToken, user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ authLogin: true })
  async refresh(@Body() dto: RefreshDto, @Req() req: RequestWithTenant, @Res({ passthrough: true }) res: Response) {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token ausente.');
    }
    const tokens = await this.authService.refresh(rawRefreshToken, dto.audience);
    this.setRefreshCookie(res, tokens);
    return { accessToken: tokens.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: RequestWithTenant, @Res({ passthrough: true }) res: Response) {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefreshToken) {
      await this.authService.logout(rawRefreshToken);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    return { success: true };
  }

  // Publico (Sprint 14) -- o link do e-mail nao carrega nenhuma sessao, so' o token cru
  // + o tenantSlug que o app cliente ja sabe (getTenantSlug()).
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    await this.emailVerification.verify(dto.tenantSlug, dto.token);
    return { success: true };
  }

  // Primeiro endpoint desta classe com guard/@Roles no metodo (nao na classe) -- os
  // outros 4 sao publicos por natureza (bootstrapping de sessao), so' este exige login.
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('customer')
  async resendVerification(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) {
      throw new ForbiddenException();
    }
    await this.emailVerification.resend(user.tenantId, user.id);
    return { success: true };
  }

  private setRefreshCookie(res: Response, tokens: TokenPair): void {
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(tokens.refreshExpiresAt));
  }
}
