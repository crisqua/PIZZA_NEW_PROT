# Testes Pendentes

Documento vivo — cada mudança que ainda não foi validada contra o Supabase de
homologação (ou em produção) entra aqui como uma linha nova. Ao validar, atualiza o
status e a data; nunca apaga a linha (histórico fica registrado, mesma convenção do
`docs/pizzaria_sprints.md`).

**Legenda de status**: ⏳ pendente · ✅ validado · ❌ falhou (ver observação).

| Funcionalidade | Onde | O que testar | Status | Data |
|---|---|---|---|---|
| Usuários da Pizzaria | Admin-Pizzarias → Vendas por Pizzaria → Ver Usuários | **Requisito:** tempo de resposta abaixo de 1s ao consultar os usuários de uma pizzaria (`GET /v1/admin/users?tenantId=`). Medir contra o homolog real e confirmar que a lista continua correta (rodar `apps/api/test/admin/admin-users.e2e-spec.ts`, especialmente o caso novo de `tenantId` + `role` combinados). Commit: `de712d1` — otimização aplicada corta 1 round trip, mas não há garantia de que sozinha alcance <1s (ver ressalva registrada na conversa). | ❌ falhou (ver observação) | 2026-09-29 |
| Acompanhar Pedido | Cliente → Confirmação do Pedido (polling a cada 10s) | **Pergunta do usuário:** dá pra deixar `GET /v1/orders/:id` abaixo de 1s? Avaliar se é possível via código. | ✅ validado (ver observação — conclusão: não é possível só com código) | 2026-09-29 |
| Expurgo do Audit Log | Sem tela — job interno (`POST /v1/internal/audit-log-retention/run`, disparado pelo `.github/workflows/audit-log-retention.yml` agendado) | **O que testar:** rodar o job contra o volume real de tenants em produção/homolog (hoje ~160) e conferir a resposta `{tenantCount, failed}` — em teste local contra o homolog real, boa parte das tentativas individuais falhou com `"Engine is not yet connected"` (ver observação). **Como testar:** (1) confirmar que os secrets `API_BASE_URL`/`AUDIT_LOG_RETENTION_SECRET` foram cadastrados no GitHub (Settings → Secrets → Actions) — sem isso o workflow agendado nem chega a chamar o endpoint; (2) disparar manualmente via `workflow_dispatch` (aba Actions → "Audit log retention" → "Run workflow") ou `curl -X POST <API_BASE_URL>/v1/internal/audit-log-retention/run -H "X-Retention-Job-Secret: <segredo>"` direto; (3) ler o `failed` no corpo da resposta e o log do Render (`Expurgo diario concluido -- X tenant(s), Y falha(s)`) — se `failed` vier alto (próximo do total de tenants), investigar `connection_limit` na `DATABASE_URL` ou reduzir a concorrência de 5 (`TENANT_CONCURRENCY` em `audit-log-retention.service.ts`) pra 2-3; (4) repetir no dia seguinte e confirmar que `failed` cai (prova que é transitório, não uma falha permanente por tenant). | 🟡 parcial (ver observação) | 2026-10-03 |
| Mudança de layout do Cliente (PROTCLINEW) | App Cliente → Cardápio, Monte sua Pizza, Carrinho, Checkout, Confirmação (fluxo inteiro) | **O que testar:** redesenho completo da Opção B (cardápio editorial, ver `docs/PROTCLINEW.md`) nas 7 telas/componentes do fluxo do cliente — `Menu.tsx` (header + busca nova + abas de categoria), `PizzaBuilder.tsx` (builder + seletor de 2º sabor), `Cart.tsx`, `Checkout.tsx`/`AddressForm.tsx`, `OrderConfirmation.tsx`. `tsc --noEmit` e `vite build` já confirmados limpos nos 4 pacotes (`apps/cliente`, `packages/ui`, `apps/pizzaria`, `apps/admin-pizzarias`) — falta a validação visual/interativa de verdade, que exige um browser (não disponível neste ambiente). **Como testar:** `pnpm dev:cliente` e seguir o fluxo completo — login → busca no cardápio (filtra e limpa certo) → trocar categoria → "meio a meio" numa pizza → escolher 2º sabor → "Monte sua Pizza" (trocar tamanho via "Alterar") → adicionar ao carrinho → Carrinho (stepper de quantidade, remover item) → Checkout (CEP real pra testar busca automática de endereço, forma de pagamento, troco) → Confirmação (código do pedido, status, polling) → "Fazer Novo Pedido" volta pro cardápio. Testar também: loja fechada bloqueia troca de categoria/ações no Cardápio; cadastro (`Auth.tsx`) com "+ Cadastrar endereço" ainda funciona (usa o mesmo `AddressForm` com o novo visual `Input variant="minimal"`, mas o resto do formulário de cadastro continua no visual antigo — mistura esperada, ver `docs/PROTCLINEW.md` seção Sprint 6); e a largura mobile real (390px) sem nada cortando. | ✅ validado | 2026-10-18 |
| Tema claro/escuro (app Cliente) | App Cliente → botão flutuante (sol/lua) no canto superior direito, visível em qualquer tela | **O que testar:** commits `7f62523` + `baf6248` — clicar no botão alterna entre tema escuro (padrão, igual hoje) e o tema claro novo (fundo papel/creme, dourado da marca escurecido pra ficar legível como texto); navegar por Cardápio/Monte sua Pizza/Carrinho/Checkout/Confirmação/Login confirmando que o tema escolhido se mantém em todas; recarregar a página com tema claro salvo e confirmar que **não pisca** tema escuro antes de aplicar o claro (script anti-flash em `index.html`); testar em largura mobile real (390px). | ✅ validado (ver observação) | 2026-10-18 |
| Confirmação visual ao adicionar item ao carrinho (toast) | App Cliente → Cardápio ("+" em pizza/bebida/sobremesa) e Monte sua Pizza ("Adicionar ao Carrinho", inclusive meio a meio) | **Achado real do usuário** durante o teste manual do PROTCLINEW acima: adicionar item (sobretudo o 2º sabor de uma meio a meio) não dava nenhuma confirmação visível além do número da barra mudar — parecia "não fez nada". Commit `3160127`: toast simples (pílula fixa no topo, `CheckCircle2` + nome do item, some sozinho após 2,2s, sem lib nova) disparado nos 4 handlers de adicionar. `tsc --noEmit` e `vite build` limpos em `apps/cliente`. **Como testar:** `pnpm dev:cliente` → clicar "+" numa pizza/bebida/sobremesa no Cardápio → confirmar que o toast aparece e some em ~2,2s; "Monte sua Pizza" → meio a meio, escolher 2º sabor → confirmar que o toast aparece ao voltar pro Cardápio (o builder já navega de volta via `setView('menu')`, não deveria mais parecer "sumiu sem feedback"); testar os 3 outros caminhos (pizza inteira, bebida, sobremesa). | ✅ validado | 2026-10-18 |
| Equipe (cadastro de funcionários + permissão por módulo) | Painel Pizzaria → item "Equipe" na sidebar (só visível pro dono) | Commit `d9bedb9` — nova tela completa + `StaffPermissionGuard` nos 4 módulos. Os 14 cenários abaixo já estão cobertos por `apps/api/test/tenants/staff-crud.e2e-spec.ts` (suíte e2e completa 224/230, os 14 novos todos verdes) — o que falta é a validação manual contra a UI/ambiente real, nunca clicada ainda: **1.** Dono cria funcionário pela tela → aparece na lista, senha nunca aparece em nenhum campo de resposta/console. **2.** Cadastrar o mesmo e-mail duas vezes → erro claro de e-mail duplicado (409), não uma tela quebrada. **3.** Logar como o funcionário recém-criado → item "Equipe" não aparece na sidebar; tentar acessar a rota da API direto (`POST/GET /tenants/me/staff`) → 403. **4.** Logar como cliente (`apps/cliente`) → mesma rota → 403. **5.** Lista de funcionários mostra todos os cadastrados do tenant, com cargo/contratação/status corretos. **6.** Confirmar isolamento: um dono não vê/edita funcionário de outra pizzaria (testável só via API, não tem como forçar pela UI). **7.** Os combos de Cargo e Tipo de Contratação sugerem os valores fixos (Atendente/Pizzaiolo/Motoboy, CLT/Freelancer) e também um valor customizado digitado antes. **8.** Tentar marcar "Financeiro"/"Estoque" pra um funcionário numa pizzaria SEM esses módulos contratados → o checkbox nem aparece na tela (confirmar que a UI já filtra certo, não só o backend). **9.** Funcionário sem a permissão "Financeiro" marcada → abrir a tela Financeiro (se o item nem aparecer na sidebar, já valida; se aparecer, o acesso tem que cair com erro). **10.** Funcionário COM "Financeiro" marcada → acessa a tela normalmente. **11.** Dono sempre acessa Financeiro, independente de qualquer configuração de permissão. **12.** Desativar um funcionário pelo toggle → ele não consegue mais logar (mensagem clara "Conta desativada", não um erro genérico); se já estiver logado em outra aba, a sessão também deve parar de funcionar depois de expirar/renovar. **13.** Reativar → login volta a funcionar normalmente. **14.** Confirmar no log de auditoria (quando a tela de consulta existir) que aparecem as entradas `user.create` e `user.status_change` pra essas ações. | ✅ validado | 2026-11-15 |
| App Cliente — moldura, cabeçalho, menu lateral e Meus Pedidos | App Cliente → Cardápio e novas telas Histórico/Acompanhe/Detalhe | Implementação de 2026-10-24 (100% frontend, sem backend novo); `tsc --noEmit` e `vite build` limpos, falta a validação visual/interativa num browser real. **Como testar** (`pnpm dev:cliente` + API rodando): **1.** Tela larga (>460px): app aparece dentro de uma moldura de celular centralizada; barra do carrinho, toast e menu lateral ficam DENTRO da moldura e não rolam junto com o conteúdo. Celular real (<=460px): app continua full-bleed, igual a antes. **2.** Cabeçalho numa linha só: hambúrguer, logo+nome, saudação + avatar com iniciais (logado) e botão de tema — sem sobreposição em 390px. Loja fechada: pill mostra "Fechado — abre hoje/amanhã às HH:MM" (precisa de horário cadastrado em Configurações). **3.** Tocar no avatar ou no hambúrguer abre o drawer — NÃO desloga mais. "Sair" só dentro do drawer e desloga de verdade; deslogado, o drawer só tem "Entrar". **4.** Fazer um pedido de teste: "Peça novamente" aparece no topo do Cardápio (só logado e com pedido nos últimos 30 dias; some durante a busca); clicar abre o detalhe com itens. **5.** "Acompanhe meus pedidos": mostra o pedido ativo, sobrevive a F5 (antes se perdia); sem pedido ativo mostra estado vazio com atalho pro histórico. **6.** Marcar o pedido como `completed` no painel da pizzaria e conferir no DevTools → Network que o polling de `GET /orders/:id` PARA depois do status final (antes ficava pra sempre). **7.** "Histórico de pedidos": pills 7/30/90 dias refazem a consulta; clicar abre o detalhe; "Voltar" do detalhe volta pro histórico (ou pro cardápio, se veio de "Peça novamente"). **8.** Tema claro/escuro continua funcionando e persiste após F5; cor do tenant continua aplicada. **9.** Checkout → confirmação continua igual (mensagem "Valeu, ...", próximos passos, botão "Fazer Novo Pedido"). | ✅ validado | 2026-11-23 |
| Dashboard — "Vendas Hoje"/"Ticket Médio" restritos a Dono/Financeiro | Painel Pizzaria → Dashboard (4 cards no topo) | Sprint 37, commit `6150374` — reaproveita a permissão "financeiro" já existente (sem permissão nova, sem mudança de backend). `tsc --noEmit` e `vite build` limpos, falta a validação manual contra a UI real. **Como testar**: **1.** Logar como Dono → os 4 cards aparecem ("Vendas Hoje", "Pedidos Hoje", "Ticket Médio", "Tempo Médio"). **2.** Na tela Equipe, marcar "Financeiro" pra um funcionário (ex. um "Gerente") → logar como ele → mesmos 4 cards. **3.** Desmarcar "Financeiro" desse funcionário (ou logar como um sem a permissão) → Dashboard mostra só "Pedidos Hoje" e "Tempo Médio", em grade de 2 colunas (não 4 com espaço vazio). **4.** Confirmar que o gráfico "Vendas da Semana" e o card "Produtos Mais Vendidos" continuam aparecendo pra esse mesmo funcionário sem "Financeiro" (ficaram de fora de propósito, decisão separada da Sprint 35). | ✅ validado | 2026-11-24 |
| Auth — login separado por app (audience customer/staff) | Tela de login do App Cliente (`pizza-new-prot-cliente.vercel.app`) e do Painel Pizzaria (`pizzariahk.vercel.app`) | Sprint 38 + adendo (commits `3fec1cc` + `20f49d2`) — corrige o achado real (conta `tenant_staff`/"Maria Costa" conseguia logar no App Cliente e ver "Peça novamente" com pedidos de OUTROS clientes) e o gap descoberto na validação manual (sessão de staff aberta no Pizzaria sobrevivia dentro do Cliente via refresh silencioso, sem passar pelo login). Suítes e2e `login.e2e-spec.ts` (11/11) + `refresh.e2e-spec.ts` (18/18 com logout) passaram contra o homolog real. **Como testar**: **1.** Login direto de conta staff (`mariacosta@pizzaqa.com.br` ou outra `tenant_staff`/`tenant_owner`) no App Cliente → erro claro "Esta conta não tem acesso a este aplicativo.", não deixa entrar. **2.** Logar como staff no Painel Pizzaria (login normal, permitido) e, na mesma aba/navegador, abrir o App Cliente → NÃO pode mais entrar sozinho (sessão não atravessa mais via refresh). **3.** Logar no App Cliente com conta `customer` legítima → continua funcionando normal (saudação, cardápio, "Peça novamente" só com os pedidos dela mesma). **4.** Logar no Painel Pizzaria com uma conta `customer` (se existir alguma de teste) → mesmo erro claro. **5.** Logar no Painel Pizzaria com Dono e com um funcionário (`tenant_staff`) → continuam funcionando normal. **6.** Logar no Admin-Pizzarias (`platform_superadmin`) → continua funcionando normal (esse app não manda `audience`). **7.** Confirmar que a mensagem de erro aparece legível na tela (não é erro genérico/tela branca). | ✅ validado | 2026-11-16 |
| Segurança — rate limit por IP em auth + overrides de dependência (Sprint 39, Prioridade 1) | Sem tela — backend só (`POST /auth/login`, `POST /auth/refresh`, `POST /auth/register`, `GET /public/tenants/:slug`) | Sem mudança de UI. `tsc --noEmit`/`nest build` limpos; `pnpm audit --prod` de 16 vulnerabilidades pra 2 (residuais, só na CLI do Prisma, não runtime); `test/auth/rate-limit.e2e-spec.ts` e `test/tenants/rate-limit.e2e-spec.ts` novos, 29/29 em `test/auth/*`, suíte completa sem regressão causada por esta mudança. **O que falta validar contra o ambiente real (Render/homolog)**: **1.** Mais de 5 logins errados seguidos do mesmo IP em `/auth/login` → 429 "Too Many Requests" (não 401) a partir da 6ª tentativa. **2.** Logins legítimos esparsados (não em sequência rápida) continuam funcionando normalmente — o limite é só pra rajada. **3.** Abrir/fechar sessão em várias abas rapidamente (`/auth/refresh`) não deve travar sozinho um usuário normal — limite de 10/min deveria bastar; se um funcionário real travar nisso em uso normal, reportar pra reavaliar o número. **4.** `GET /public/tenants/:slug` (carregamento normal do App Cliente) não trava em uso normal — só testável de verdade com tráfego real do Render, não local. **5.** Confirmar que o Render tem as env vars `AUTH_LOGIN_RATE_LIMIT_IP_PER_MIN`/`AUTH_REFRESH_RATE_LIMIT_IP_PER_MIN`/`PUBLIC_TENANT_RATE_LIMIT_IP_PER_MIN` cadastradas (ou aceitar os defaults de código: 5/10/20) — sem isso os limites de produção ficam nos valores de fallback do código, que são os mesmos valores pretendidos, então não é bloqueante, só checar. | ⏳ pendente | 2026-12-05 |

---

## Observações

**Usuários da Pizzaria (2026-09-29)**: correção validada (`admin-users.e2e-spec.ts`
completo, 6/6 verde, incluindo o caso `tenantId`+`role` — isolamento entre tenants
confirmado, sem vazamento de dado). **A meta de <1s NÃO foi alcançada**: medido contra
produção real (`pizza-api-homolog.onrender.com`), 8 tentativas entre `?tenantId=` e
`?tenantId=&role=` combinados, todas entre **1,1s e 1,6s** — nenhuma abaixo de 1s. A
correção (cortar 1 round trip) é real e ajuda, mas o piso de resposta é dominado pelo
handshake de conexão do Render Free por transação, não pelo número de idas ao banco
dentro dela — mesmo diagnóstico já registrado em `docs/pizzaria_sprints.md` (frente
"Desempenho Sistema"). Pra cruzar a barreira de 1s de forma confiável, a alavanca que
resta é o upgrade de infra do Render (decisão já tomada de adiar pra quando houver
receita/escala), não mais otimização de código nesta rota específica.

**Acompanhar Pedido (2026-09-29)**: usuário reportou 2,06s num `GET /v1/orders/:id`
que retornou **304 Not Modified** (status não tinha mudado desde o poll anterior).
`OrdersService.findOne()` já é 1 única query por chave primária (`findUnique`,
sem loop) — não sobra nada pra otimizar na consulta em si. O 304 prova o ponto: ele só
economiza bytes na resposta, o backend ainda roda o pipeline inteiro (guard, abrir
transação, query, serializar, só então comparar) antes de decidir não mandar o corpo —
por isso levou o mesmo ~2s de qualquer outra chamada. **Conclusão: não dá pra cruzar a
barreira de 1s só com mudança de código nesta rota** — é o mesmo piso de conexão do
Render Free já confirmado em toda outra medição desta sessão (health check, vendas por
pizzaria, usuários por pizzaria, todas na faixa de 1,1-2,2s independente da
complexidade da query). As únicas duas alavancas reais: upgrade de infra do Render
(decisão já adiada pra quando houver receita/escala), ou reduzir a frequência do
polling / trocar por push (WebSocket/realtime, já no backlog fora do MVP) — nenhuma
das duas é uma correção de código nesta sprint.

**Expurgo do Audit Log (2026-10-01)**: implementado e testado via e2e (suíte isolada
com tenant descartável, passou limpo), mas rodado também, nesta sessão, contra o
homolog real — que já acumula **~160 tenants** de sprints anteriores. Sob esse volume,
`AuditLogRetentionService.runDailyRetention()` (que percorre `mapWithConcurrency`,
concorrência 5, um `runInTenantContext` por tenant) viu boa parte das tentativas
individuais falhar com `PrismaClientUnknownRequestError: Engine is not yet connected`
— erro do motor do Prisma, não do SQL em si (a mesma query `DELETE ... RETURNING *` +
`INSERT INTO audit_logs_archive` funciona corretamente quando testada isolada contra
1 tenant). O try/catch por tenant já existente isolou cada falha (nenhuma travou as
outras, o job sempre terminou e devolveu `{tenantCount, failed}`), e **não há perda de
dado** — um tenant que falha hoje é só reprocessado no próximo ciclo (o próximo dia
simplesmente teria >30 dias de dado acumulado pra mover, não um buraco permanente).
Mas o padrão (muitas falhas de uma vez, concentradas) sugere que o pooler do Supabase
e/ou o Prisma Client não aguentam bem ~32 transações concorrentes-em-rajada (160
tenants / lotes de 5) nesse ambiente. Hipóteses a investigar se o sintoma voltar:
(1) `connection_limit` explícito na `DATABASE_URL` (hoje ausente, Prisma calcula
sozinho a partir da CPU); (2) reduzir `TENANT_CONCURRENCY` de 5 pra 2-3.

**Atualização (2026-10-03)**: secrets `API_BASE_URL`/`AUDIT_LOG_RETENTION_SECRET`
cadastrados no GitHub + Render (ver `docs/pizzaria_sprints.md`, Sprint 15). Disparo
manual (`workflow_dispatch`) confirmado com **sucesso** — primeira vez que o job rodou
passando pela API real do Render, não direto no Supabase local. Step "Trigger
retention job" terminou verde em 1m 6s, sem o sintoma de "Engine is not yet connected"
reproduzido (reforça a hipótese de que o caminho via Render não sofre do mesmo
problema que bater direto do laptop no pooler). **Ainda em aberto**: o corpo da
resposta (`{tenantCount, failed}`) não foi inspecionado nesse disparo — `curl -sf` só
confirma HTTP 2xx, não o conteúdo — falta ler o log de resumo no Render
(`Expurgo diario concluido -- X tenant(s), Y falha(s)`) pra confirmar que `failed`
veio baixo/zero antes de marcar este item como totalmente validado.

**Tema claro/escuro (2026-10-18)**: usuário testou ao vivo contra o app real. Achado
real na primeira tentativa — o botão flutuante ficava em cima do botão de login/conta
do Menu.tsx (mesmo canto superior direito), corrigido no mesmo dia (commit `baf6248`,
deslocado pra abrir espaço entre os dois). Depois da correção, usuário confirmou
("ficou mto bom") — validação visual real feita por ele, compensando a limitação desta
sessão de não ter browser com a API local rodando.

**Auth — login separado por app (2026-11-16)**: validado ao vivo pelo usuário contra
os 2 apps reais, em 2 rodadas. **1ª rodada** (login direto): tentou logar a conta da
Maria (`tenant_staff`) direto no App Cliente real → recebeu "Esta conta não tem
acesso a este aplicativo." (item 1, confirmado por print). **2ª rodada** (achado
novo, levou ao adendo do refresh): logou a Maria normalmente no Painel Pizzaria
(item 5, confirmado — login de staff continua funcionando) e abriu o App Cliente
numa aba nova do mesmo navegador → ela entrou lá também, SEM passar pelo login,
porque o refresh de sessão ainda não checava `audience` (só o login checava).
Corrigido no mesmo dia (commit `20f49d2`, ver `docs/pizzaria_sprints.md` Sprint 38).
Usuário repetiu o teste depois da correção subir (confirmado via bundle de produção
já atualizado) e confirmou "Ok funcionou!" (item 2). Item 7 (mensagem legível)
também confirmado pelos mesmos prints. Itens 3, 4 e 6 testados em seguida pelo
usuário contra o ambiente real — "todos itens foram testados ok".

## Como usar este documento

1. Toda mudança de código que não foi exercitada contra o ambiente real (homolog/produção) nesta sessão ganha uma linha aqui: qual funcionalidade (nome que você reconhece na tela, não o nome técnico do código), onde ela fica no sistema, o que precisa ser verificado, e a data em que foi implementada.
2. Ao rodar o teste de verdade, atualiza o Status (✅/❌) e a Data para a data da validação — não abre linha nova pra isso, edita a existente.
3. Se o teste falhar, mantém ❌ e adiciona uma nota curta logo abaixo da tabela (mesma seção de "observações"), explicando o que quebrou.
