import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../utils/create-test-app';

// Sobrescreve so' pra este arquivo (limit em tenants-public.module.ts e' lido POR
// REQUISICAO, nao uma vez no boot -- mesmo motivo do test/orders/rate-limit.e2e-spec.ts
// e test/auth/rate-limit.e2e-spec.ts) -- localmente/CI o .env/workflow sobem o limite
// pra 1000 (pra nao atrapalhar os outros arquivos de teste de tenants-public), entao
// este arquivo precisa do proprio valor baixo pra conseguir estourar o limite de verdade.
const PUBLIC_TENANT_IP_LIMIT_PER_MIN = 3;

describe('Rate limiting em GET /v1/public/tenants/:slug', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const slug = `rl-public-${randomUUID().slice(0, 8)}`;
  let tenantId: string;

  const originalLimit = process.env.PUBLIC_TENANT_RATE_LIMIT_IP_PER_MIN;

  beforeAll(async () => {
    process.env.PUBLIC_TENANT_RATE_LIMIT_IP_PER_MIN = String(PUBLIC_TENANT_IP_LIMIT_PER_MIN);

    app = await createTestApp();
    prisma = app.get(PrismaService);
    const tenant = await prisma.tenant.create({ data: { name: 'RL Public Test', slug, primaryColor: '#ABCDEF' } });
    tenantId = tenant.id;
  });

  afterAll(async () => {
    process.env.PUBLIC_TENANT_RATE_LIMIT_IP_PER_MIN = originalLimit;
    await prisma.tenant.delete({ where: { id: tenantId } });
    await app.close();
  });

  it(`estoura o limite de ${PUBLIC_TENANT_IP_LIMIT_PER_MIN}/min por IP -- a requisicao seguinte retorna 429`, async () => {
    const send = () => request(app.getHttpServer()).get(`/v1/public/tenants/${slug}`);

    for (let i = 0; i < PUBLIC_TENANT_IP_LIMIT_PER_MIN; i++) {
      const res = await send();
      expect(res.status).not.toBe(429);
    }

    const blocked = await send();
    expect(blocked.status).toBe(429);
  });
});
