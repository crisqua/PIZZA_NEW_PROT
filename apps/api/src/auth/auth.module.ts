import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { StaffPermissionGuard } from '../common/staff-permission.guard';
import { ConsoleEmailSender } from '../email/console-email-sender.service';
import { EMAIL_SENDER } from '../email/email-sender.interface';
import { EmailVerificationService } from '../email/email-verification.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';

// Sprint 39 -- rate limiting por IP em auth, mesmo padrao da Sprint 15 (ThrottlerModule
// escopado a este modulo, "limit" como funcao lida por requisicao -- nao uma vez so' no
// boot -- pra nao quebrar a suite e2e que roda --runInBand e faz dezenas de
// login/refresh em sequencia; so' o teste de rate limit em si abaixa a env var pra si
// mesmo). Login e refresh/register tem limites DIFERENTES de proposito: login e'
// disparado manualmente por usuario (raro, alvo natural de forca bruta -- limite baixo);
// refresh e' automatico (token de acesso dura 15min, varios funcionarios/abas atras do
// mesmo IP/NAT de uma pizzaria legitimamente disparam varios refreshes por minuto --
// limite mais alto pra nao bloquear uso normal). Dois nomes para poder dar @SkipThrottle
// cruzado por rota (ver auth.controller.ts) em vez de misturar os dois limites na mesma
// rota.
const LOGIN_IP_LIMIT_PER_MIN = () => Number(process.env.AUTH_LOGIN_RATE_LIMIT_IP_PER_MIN ?? 5);
const REFRESH_IP_LIMIT_PER_MIN = () => Number(process.env.AUTH_REFRESH_RATE_LIMIT_IP_PER_MIN ?? 10);

@Module({
  // Sem secret/expiresIn global de proposito: access e refresh usam segredos diferentes,
  // passados por chamada em jwtService.signAsync/verifyAsync (ver AuthService).
  imports: [
    JwtModule.register({}),
    AuditLogModule,
    ThrottlerModule.forRoot([
      { name: 'authLogin', ttl: 60_000, limit: LOGIN_IP_LIMIT_PER_MIN },
      { name: 'authRefresh', ttl: 60_000, limit: REFRESH_IP_LIMIT_PER_MIN },
    ]),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    // Sprint "Equipe" -- agrupado aqui com RolesGuard (mesma familia de autorizacao,
    // mesmo unico provider real: Reflector, ja global do @nestjs/core) em vez de um
    // modulo novo so' pra isto; todo controller que usa RolesGuard hoje ja importa
    // AuthModule, entao ja ganha acesso a este guard tambem sem import extra.
    StaffPermissionGuard,
    EmailVerificationService,
    // Token de injecao por string (nao a classe direta) -- e' isso que permite trocar
    // por ResendEmailSender/SmtpEmailSender/etc no dia que o provedor for escolhido,
    // mudando so' esta linha (Sprint 14).
    { provide: EMAIL_SENDER, useClass: ConsoleEmailSender },
  ],
  exports: [AuthService, JwtAuthGuard, RolesGuard, StaffPermissionGuard, JwtModule],
})
export class AuthModule {}
