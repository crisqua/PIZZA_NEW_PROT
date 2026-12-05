# pizzaria-tenant — Pizzaria: análise de tenant e segurança

> **Nota (2026-12-05):** documento bruto de uma revisão estática feita por outra sessão
> do Claude Code (branch `docs/analise-tenant-seguranca`, commit `2148524`), trazido
> aqui como referência. Os achados foram reconferidos contra o código/ambiente reais —
> ver `docs/pizzaria_sprints.md`, Sprint 39, pra saber o que foi confirmado, o que foi
> reavaliado (severidade diferente) e o que foi descartado, antes de agir em cima de
> qualquer item abaixo.

Revisão estática em 05/12/2026 do repositório `crisqua/PIZZA_NEW_PROT` (commit a0a7a9f, clone raso). Não rodei o app, não fiz teste de invasão e não conferi variáveis do Render/Vercel/Supabase.

## Contexto

- SaaS white-label multi-tenant para pizzarias. Monorepo pnpm: API NestJS + Prisma (`apps/api`) e três frontends (`cliente`, `pizzaria`, `admin-pizzarias`).
- Infra: Supabase (Postgres, homolog), Render (`pizza-api-homolog`), Vercel.
- Modelo de tenant: schema compartilhado com `tenant_id`, RLS forçada, FKs compostas escritas à mão em `orders`, `order_items`, `products` e `refresh_tokens`.
- Sessão: refresh em cookie `httpOnly`, `secure` em produção, `sameSite: none` em produção (e `strict` em dev).
- Já existem: `helmet`, CI com gitleaks, retenção de audit log, rate limit no módulo de pedidos.

## O que está bem

- RLS ativa e forçada nas 13 tabelas com `tenant_id`: audit_logs, audit_logs_archive, categories, email_verification_tokens, expenses, inventory_items, order_daily_sequences, order_items, orders, products, refresh_tokens, subscriptions, users.
- Nenhum `$queryRawUnsafe` / `$executeRawUnsafe`.
- Nenhum segredo versionado; só `.env.example`. Gitleaks no CI.
- Nenhuma rota autenticada aceita `x-tenant` ou `tenantId` do cliente.
- `helmet` e CORS por lista de origens (`CORS_ORIGIN`) configurados.
- O projeto é o mais maduro dos três em processo (regras operacionais registradas, `TESTES_PENDENTES.md`, audit log).

## Achados

### P1 — Dependências com CVE em produção (alta)

`pnpm audit --prod`: 16 vulnerabilidades (2 críticas, 9 altas, 4 moderadas, 1 baixa). Principais: `proxy-addr` (crítica), `cross-spawn` (crítica e altas), `body-parser`, `multer` (várias faixas, inclusive `=2.2.0`), `deepmerge-ts`, `effect`. Parte vem de ferramentas de build (Prisma/`effect`, `cross-spawn`), mas `proxy-addr`, `body-parser` e `multer` entram pelo Express/Nest e rodam em produção.

### P2 — Rate limit só em pedidos (alta)

`ThrottlerModule.forRoot` está escopado ao `OrdersModule` (decisão registrada no código). Não encontrei `@Throttle` nem bloqueio de tentativas em `/auth/login`, `/auth/refresh` ou nas rotas públicas de tenant. Não confirmei se existe outra proteção (por exemplo no Render ou em middleware); precisa ser verificado.

### P3 — Cookie `sameSite: none` em produção (média)

Necessário se os frontends ficam em domínio diferente da API, mas deixa `/auth/refresh` e `/auth/logout` dependentes só do CORS e do cookie. Verificar se exigem algo além do cookie (header customizado, checagem de `Origin`).

### P4 — Repositório público (média)

`PIZZA_NEW_PROT` está público no GitHub, com docs internos de arquitetura, dimensionamento de infra e status de sprints. Não achei segredos, mas confirme se a exposição é intencional.

### P5 — Resolução de tenant no login (a verificar)

O tenant é identificado por `slug` (rota pública `GET /public/tenants/:slug`). Não confirmei no código como `RequestWithTenant` é preenchido no `/auth/login` nem se o tenant do JWT é sempre validado contra o usuário.

## Ações

### Prioridade 1

- [ ] Atualizar `@nestjs/platform-express`/`multer`/`body-parser` e `proxy-addr` (via Express); rodar `pnpm audit --prod` até zerar crítica/alta de runtime.
- [ ] Aplicar rate limit em `/auth/login`, `/auth/refresh` e `/public/tenants/:slug`, por IP e por email, com limites mais baixos que os de pedidos.
- [ ] Confirmar no código e em teste e2e que `/auth/refresh` e `/auth/logout` não são acionáveis por CSRF com `sameSite: none`.

### Prioridade 2

- [ ] Revisar `docs/TESTES_PENDENTES.md` e fechar o que ainda não foi validado em homolog.
- [ ] Ler o fluxo de login e documentar como o tenant é resolvido e validado contra o usuário.
- [ ] Decidir se o repositório deve ser privado.

### Prioridade 3

- [ ] Teste e2e de isolamento entre dois tenants para cada módulo (orders, catalog, inventory, financial).
- [ ] Conferir que a role de conexão da API **não** é `postgres`/`service_role` e que o tenant é aplicado com `SET LOCAL` em transação (pooler).
- [ ] Antes do primeiro cliente real, criar o ambiente de produção separado do `-homolog`, como o próprio `CLAUDE.md` prevê.

## Pendências de verificação

- Variáveis de produção/homolog no Render e na Vercel.
- Role usada em `DATABASE_URL`.
- Resultado do último run do CI (conferir `success`).
