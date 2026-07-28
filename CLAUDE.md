# UltraPay / LaranjaPay — CLAUDE.md

Projeto: gateway de pagamentos (Pix, cobranças, funis). Stack: TanStack Start + TanStack
Router, Drizzle ORM, Postgres, deploy Vercel. Marca **laranja** (#FF6A00 / #050505) — nunca
azul/verde.

## Deploy (produção)

- **Projeto Vercel**: `ultracash` (team rm0ntoyas-projects). Domínio prod: **laranja.site**
  (apex faz 308→www; deploy aliasa `*.laranja.site`, cobre www + apex).
- **Deploy é por CLI, NÃO por git**: `npx vercel deploy --prod --yes` sobe o **diretório de
  trabalho atual inteiro** (respeita `.vercelignore`), não o commit. Ou seja: arquivos NÃO
  commitados VÃO pra prod. O estado vivo de prod ≈ a árvore de trabalho suja, não o HEAD.
  → Pra deployar, rode da **raiz do projeto** (`/Users/r.montoya/projetos/ultrapay`) com a
    árvore como está. Não tente "isolar via worktree limpo do HEAD" — regride o que só existe
    sem commit (ex.: painel admin profissional com métricas mora em mudanças não-commitadas).
- Sempre confirme `git branch --show-current` + `pwd` antes de deployar.

## Banco de dados (produção)

- **RDS Postgres**, região **sa-east-1**, instância `ultracash-prod`, db `neondb` (nome
  herdado da migração do Neon), user `ultracash_admin`, público. Host:
  `ultracash-prod.cl8mu4swkkid.sa-east-1.rds.amazonaws.com:5432`, `sslmode=require`.
- **Senha NÃO está em Secrets Manager** nem legível. `DATABASE_URL` no Vercel é var
  **Sensitive** → `vercel env pull` retorna vazio. `.env.production` local também vazio.
  A senha mestre só é obtida com o usuário (ou reset via `aws rds modify-db-instance`, que
  derruba prod até atualizar a var no Vercel + redeploy).
- **Deploy Vercel NÃO roda migrations.** Coluna/tabela faltando = 500 em toda query.
  Rodar migration manual pós-deploy contra o RDS prod (postgres-js, `ssl:'require'`).
  Migrations Drizzle em `migrations/` + índice em `migrations/meta/_journal.json` (adicionar
  a entrada `idx/tag` ao criar arquivo novo).

## Feature: Modo manutenção global (2026-07-23)

- Coluna `platform_settings.maintenance_mode` (migration `0091_maintenance_mode.sql`).
- Service `isMaintenanceMode`/`setMaintenanceMode` em `src/services/platform-settings.ts`.
- Server fns em `src/lib/api/admin-platform.functions.ts`: `getMaintenanceStatusFn` (PÚBLICO,
  usado pelo gate; retorna `{maintenance, role}`), `setMaintenanceModeFn` (admin, com audit).
- Gate global em `src/routes/__root.tsx` (`beforeLoad` chama status a cada navegação; se
  manutenção ON e visitante não-admin e fora de `/auth`|`/admin` → `<MaintenanceScreen/>`).
- Tela: `src/components/MaintenanceScreen.tsx` (dark, laranja, standalone).
- Toggle admin: card no topo de `/admin/configuracoes`.
- Ativação: painel `/admin/configuracoes`. Admin nunca é bloqueado (bypassa pra desligar).

## Feature: Créditos Infinitos Lovable (2026-07-28)

- Página `/app/lovable` (qualquer logado): cria/gerencia contas da extensão Lovable e
  gera links de revenda.
- Backend externo: Lambda `lovable-auth` (us-east-1, RDS privado). Rotas admin novas
  (`/api/admin/users` POST/GET/PATCH/DELETE) protegidas por header `x-admin-secret`.
  Deploy dela é separado: `~/Downloads/lovable-auth/deploy.sh`.
- Env na Vercel: `LOVABLE_API_BASE`, `LOVABLE_ADMIN_SECRET` (Sensitive) — já configuradas
  em production/preview/development.
- Posse das contas em `lovable_accounts` (migration `0093_lovable_accounts.sql`). A Lambda
  NÃO autoriza nada — a checagem de dono mora inteiramente no LaranjaPay.
- Conta vendida nasce SEM device: o primeiro login do comprador vincula o dispositivo
  dele, para sempre. Nunca criar conta com device_id sintético para um comprador.
- Taxa da venda: `platform_settings.lovable_fee_bps` (default 2000 = 20%), aplicada em
  `criarCheckoutCobranca` no lugar da taxa do usuário quando o plano é `lovable_account`.
- Links Lovable são PIX-only, com e-mail obrigatório no checkout.
- **🚨 BLOQUEANTE, PENDENTE em produção**: migration `0093_lovable_accounts.sql` ainda não
  rodou no RDS prod (precisa da senha mestre, só com o usuário — ver seção "Banco de dados"
  acima). **O código já foi deployado (2026-07-28) sem essa migration.** `listarPlanos`
  (`src/services/link-plans.ts`) faz `db.select()` de TODAS as colunas de `link_plans`,
  incluindo `lovable_access_days` — e essa função é chamada por `getCheckoutView`, que serve
  **todo** `/pay/:slug` público. Sem a coluna, isso é `42703 column does not exist` → **500
  em QUALQUER checkout de QUALQUER vendedor**, não só em telas Lovable. Rodar a migration
  o quanto antes — não é opcional, é reparo de um deploy já quebrado.

## Padrões úteis

- Toggles globais: tabela `platform_settings` (id='global'), padrão via `?? default` quando
  não há linha. Server fn admin usa `.middleware([adminMiddleware])` + `adminAudit(...)`.
- Rota admin protegida: `admin.tsx` `beforeLoad` → `getAdminFn()`, role !== 'admin' → notFound.
- TanStack Router: rota filha só renderiza se a rota-pai tiver `<Outlet/>`.
- Baseline de testes locais tem falhas pré-existentes (sem DATABASE_URL = skips); não é regressão.

## Segurança

- Nunca commitar/persistir segredos (senha do RDS, chaves). Usar só em runtime.
- Deploy/migração são ações de prod — confirmar antes.
