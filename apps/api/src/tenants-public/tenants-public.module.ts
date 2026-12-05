import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { TenantsPublicController } from './tenants-public.controller';

// Sprint 39 -- rota publica (sem login), mesmo padrao de rate limit por IP das
// Sprints 15/39 (ThrottlerModule escopado a este modulo, "limit" como funcao lida por
// requisicao pra nao quebrar a suite e2e --runInBand). Limite mais alto que login/refresh
// de proposito: e' so' leitura de branding (nome/cor/logo), sem senha envolvida, mas ainda
// vale limitar pra nao virar scraping de slugs em massa.
const PUBLIC_TENANT_IP_LIMIT_PER_MIN = () => Number(process.env.PUBLIC_TENANT_RATE_LIMIT_IP_PER_MIN ?? 20);

@Module({
  imports: [ThrottlerModule.forRoot([{ name: 'ip', ttl: 60_000, limit: PUBLIC_TENANT_IP_LIMIT_PER_MIN }])],
  controllers: [TenantsPublicController],
})
export class TenantsPublicModule {}
