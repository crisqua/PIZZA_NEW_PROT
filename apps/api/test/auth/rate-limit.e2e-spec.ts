import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { TenantContextService } from '../../src/prisma/tenant-context.service';
import { createTestApp } from '../utils/create-test-app';
import { extractCookieValue } from '../utils/cookies';
import { cleanupTenantWithUser, seedTenantWithUser, SeededTenantUser } from '../utils/seed-auth-fixtures';

const REFRESH_COOKIE_NAME = process.env.REFRESH_COOKIE_NAME ?? 'pizza_refresh';

// Sobrescreve so' pra este arquivo (limit em auth.module.ts e' lido POR REQUISICAO, nao
// uma vez no boot -- mesmo motivo do test/orders/rate-limit.e2e-spec.ts) -- localmente/CI
// o .env/workflow sobem os limites de auth pra 1000 (pra nao atrapalhar
// login.e2e-spec.ts, que faz varios logins na mesma suite), entao este arquivo precisa
// do proprio valor baixo pra conseguir estourar o limite de verdade.
const LOGIN_IP_LIMIT_PER_MIN = 3;

describe('Rate limiting em POST /v1/auth/login', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantContext: TenantContextService;
  let user: SeededTenantUser;
  let rawRefreshToken: string;

  // process.env NAO e' isolado por arquivo pelo Jest com --runInBand -- guarda o valor
  // original pra restaurar no afterAll, senao um arquivo que rodar depois deste no
  // mesmo processo herdaria o limite baixo por engano.
  const originalLoginLimit = process.env.AUTH_LOGIN_RATE_LIMIT_IP_PER_MIN;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    tenantContext = app.get(TenantContextService);
    user = await seedTenantWithUser(prisma, tenantContext, { slugPrefix: 'rl-auth', role: 'tenant_owner' });

    // Login normal ANTES de abaixar o limite -- pega um refresh token valido pra provar
    // depois (teste 2) que estourar "authLogin" nao afeta "authRefresh" (throttlers
    // nomeados separados, ver auth.module.ts).
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: user.email, password: user.password, tenantSlug: user.tenantSlug })
      .expect(200);
    rawRefreshToken = extractCookieValue(loginRes, REFRESH_COOKIE_NAME);

    process.env.AUTH_LOGIN_RATE_LIMIT_IP_PER_MIN = String(LOGIN_IP_LIMIT_PER_MIN);
  });

  afterAll(async () => {
    process.env.AUTH_LOGIN_RATE_LIMIT_IP_PER_MIN = originalLoginLimit;
    await cleanupTenantWithUser(prisma, tenantContext, user);
    await app.close();
  });

  it(`estoura o limite de ${LOGIN_IP_LIMIT_PER_MIN}/min por IP -- a tentativa seguinte retorna 429 mesmo com senha errada`, async () => {
    const send = () =>
      request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: user.email, password: 'senha-errada-de-proposito', tenantSlug: user.tenantSlug });

    // O login do beforeAll (pra pegar o refresh token) ja consumiu 1 do contador
    // "authLogin" deste mesmo IP/processo -- so' faltam LOGIN_IP_LIMIT_PER_MIN - 1 pra
    // chegar no limite (todas devem passar pelo guard: 401 por senha errada, nao 429).
    for (let i = 0; i < LOGIN_IP_LIMIT_PER_MIN - 1; i++) {
      const res = await send();
      expect(res.status).toBe(401);
    }

    // A proxima estoura o limite -- nem chega a validar a senha.
    const blocked = await send();
    expect(blocked.status).toBe(429);
  });

  it('login estourado nao bloqueia refresh (throttlers nomeados separados)', async () => {
    // Mesmo IP/processo do teste anterior, que acabou de estourar "authLogin" -- se os
    // 2 throttlers nao fossem de verdade independentes, este refresh tambem tomaria 429.
    await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${rawRefreshToken}`)
      .expect(200);
  });
});
