# Créditos Infinitos Lovable — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que qualquer usuário logado do LaranjaPay crie e gerencie contas da extensão "Créditos Infinitos Lovable", e venda acessos por link de pagamento que provisiona a conta e entrega a credencial por email automaticamente, retendo 20% para a plataforma.

**Architecture:** Três camadas. (1) A Lambda `lovable-auth` na AWS ganha rotas admin autenticadas por `x-admin-secret` para criar/listar/alterar/deletar contas — a conta vendida nasce **sem dispositivo vinculado**, para que o primeiro login do comprador vincule o dispositivo dele. (2) O Postgres do LaranjaPay ganha a tabela `lovable_accounts`, que é a **única** fonte de posse (a Lambda não sabe quem é dono de quê). (3) A venda reaproveita o pipeline de `payment_links` que já existe: um `link_plans` com `delivery_type = 'lovable_account'` dispara o provisionamento dentro de `sendDeliveryForLinkPayment`, que já é chamada pelos webhooks OnlyUp, GGPix e Asaas.

**Tech Stack:** TanStack Start + TanStack Router, Drizzle ORM, Postgres, Vitest, Node 22 (Lambda), `pg` (Lambda), nodemailer via `src/lib/email/smtp.ts`, deploy Vercel por CLI.

**Spec:** `docs/superpowers/specs/2026-07-28-lovable-creditos-infinitos-design.md`
**Referência externa (segredos de produção — não copiar nada para o repo):** `~/Downloads/lovable-auth/SISTEMA.md`

## Global Constraints

- Marca laranja: `#FF6A00` sobre `#050505`. **Nunca** azul ou verde em elementos de marca.
- Todo texto de UI e mensagem de erro em **português do Brasil**.
- `LOVABLE_ADMIN_SECRET` e `LOVABLE_API_BASE` são **server-only**. Jamais importados em módulo alcançável pelo bundle do cliente. Todo acesso passa por `*.functions.ts` com `authMiddleware`.
- Senhas geradas com `crypto.randomBytes`, nunca `Math.random`.
- A senha da conta Lovable **nunca é persistida** em nenhum banco. É exibida uma vez na criação manual e enviada por email na venda.
- Percentual da plataforma é armazenado em **basis points** (`percentBps`), padrão `2000` (= 20%), seguindo `FeeSchedule` em `src/domain/fee/fee-config.ts`.
- Autorização: toda função de serviço que toca uma conta Lovable recebe `userId` e filtra por `lovable_accounts.user_id` **antes** de chamar a Lambda. A Lambda aceita qualquer UUID válido — ela não autoriza nada.
- Links Lovable aceitam **apenas PIX**: `acceptsBoleto: false`, `acceptsCard: false`, `emailFieldMode: 'required'`.
- Migrations: arquivo em `migrations/NNNN_nome.sql` **mais** entrada `{idx, version:"7", when, tag, breakpoints:true}` em `migrations/meta/_journal.json`. O deploy da Vercel **não** roda migrations — rodar à mão no RDS de produção depois.
- O baseline local de testes já tem falhas por falta de `DATABASE_URL_TEST`. Isso não é regressão; compare com o baseline antes de acusar quebra.
- Commits em português, formato Conventional Commits.
- Nunca criar conta Lovable de teste pelo formulário no browser de uma máquina real: o vínculo de dispositivo é permanente e queimaria a máquina. Testes contra a Lambda usam `curl` com emails `teste-admin-*@exemplo.com`, apagados ao final.

## Estrutura de arquivos

**Repositório `lovable-auth` (fora deste repo, em `~/Downloads/lovable-auth`):**

| Arquivo | Responsabilidade |
|---|---|
| `lambda/index.mjs` (modificar) | 4 rotas admin novas + guard `requireAdmin` + CORS com PATCH/DELETE |
| `deploy.sh` (modificar) | passar `ADMIN_SECRET` no `--environment` |
| `.env.local` (modificar, não versionado) | guardar `ADMIN_SECRET` |

**Repositório LaranjaPay:**

| Arquivo | Responsabilidade |
|---|---|
| `src/db/schema/lovable-accounts.ts` (criar) | tabela de posse + enums |
| `src/db/schema/index.ts` (modificar) | reexport |
| `src/db/schema/platform-settings.ts` (modificar) | `lovable_fee_bps`, `lovable_extension_url` |
| `src/db/schema/link-plans.ts` (modificar) | valor de enum `lovable_account` + `lovable_access_days` |
| `migrations/0093_lovable_accounts.sql` (criar) | DDL das três mudanças acima |
| `migrations/meta/_journal.json` (modificar) | entrada idx 93 |
| `src/test/db.ts` (modificar) | `lovable_accounts` no TRUNCATE |
| `src/lib/lovable/client.ts` (criar) | HTTP client da API admin da Lambda; só fala HTTP, sem regra de negócio |
| `src/services/platform-settings.ts` (modificar) | `getLovableSettings` / `setLovableSettings` |
| `src/services/lovable.ts` (criar) | regras: posse, criação, listagem, provisionamento de venda |
| `src/services/payment-link.ts` (modificar) | override de taxa quando o plano é Lovable + ramo de entrega |
| `src/services/link-plans.ts` (modificar) | aceitar `deliveryType: 'lovable_account'` + `lovableAccessDays` |
| `src/lib/email/templates.ts` (modificar) | `lovableCredentialEmail` |
| `src/lib/email/send.ts` (modificar) | `sendLovableCredentialEmail` |
| `src/lib/api/lovable.functions.ts` (criar) | server fns do usuário |
| `src/lib/api/admin-platform.functions.ts` (modificar) | leitura/escrita das configs Lovable |
| `src/routes/app.lovable.tsx` (criar) | página com banner, contas e links de revenda |
| `src/routes/admin.configuracoes.tsx` (modificar) | card de configuração Lovable |
| `src/painel/components/PainelShell.tsx` (modificar) | item de menu + título da página |

---

## Task 1: Rotas admin na Lambda `lovable-auth`

**Files:**
- Modify: `~/Downloads/lovable-auth/lambda/index.mjs` (helpers após `EMAIL_RE`, handlers antes do router, router no fim)
- Modify: `~/Downloads/lovable-auth/deploy.sh:24` (linha do `--environment`)
- Modify: `~/Downloads/lovable-auth/.env.local` (não versionado)

**Interfaces:**
- Consumes: nada (primeira task)
- Produces: HTTP admin API consumida pela Task 4.
  - `POST /api/admin/users` body `{email, name?, password, access_days?}` → `201 {user}`
  - `GET /api/admin/users?ids=a,b` → `200 {users: [...]}`
  - `PATCH /api/admin/users/:id` body `{access_days}|{lifetime}|{is_active}|{unbind_device}` → `200 {user}`
  - `DELETE /api/admin/users/:id` → `200 {ok:true}`
  - Formato de `user`: `{id, email, name, is_active, access_expires_at, device_id, bound_at, last_seen_at}`. `access_expires_at` é ISO ou `null` (vitalício). `device_id` é `null` quando a conta está órfã.

**Contexto para quem nunca viu este código:** `lambda/index.mjs` é um único arquivo ESM. Não há framework: o `handler` exportado no fim compara `event.rawPath` com strings. `pool` é um `pg.Pool` no escopo do módulo (reaproveitado entre invocações). `json(status, body)` monta a resposta com CORS. `parseBody(event)` decodifica o corpo. `hashPassword(senha)` devolve a string `scrypt$salt$hash`. Não existe suíte de testes neste projeto — a verificação é por `curl` depois do deploy.

- [ ] **Step 1: Gerar o segredo admin e gravar no `.env.local`**

```bash
cd ~/Downloads/lovable-auth
ADMIN_SECRET="$(openssl rand -base64 36)"
printf 'ADMIN_SECRET=%s\n' "$ADMIN_SECRET" >> .env.local
chmod 600 .env.local
grep -c ADMIN_SECRET .env.local   # deve imprimir 1
```

Guarde o valor: a Task 4 grava o mesmo segredo na Vercel. Não escreva esse valor em nenhum arquivo versionado, nem em mensagem de commit.

- [ ] **Step 2: Adicionar o guard `requireAdmin` no `index.mjs`**

Inserir logo depois da linha `const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;`:

```js
// ---------------------------------------------------------------------------
// Guard das rotas administrativas.
// Comparação em tempo constante sobre o SHA-256 dos dois valores: iguala o
// tamanho dos buffers (timingSafeEqual exige) sem vazar o comprimento do segredo.
// Sem ADMIN_SECRET no ambiente as rotas respondem 503 — nunca "aberto por omissão".
// ---------------------------------------------------------------------------

function requireAdmin(event) {
    const secret = process.env.ADMIN_SECRET;
    if (!secret) return json(503, { error: 'Rotas administrativas indisponíveis.' });
    const headers = event.headers || {};
    const sent = headers['x-admin-secret'] || headers['X-Admin-Secret'] || '';
    const a = createHash('sha256').update(String(sent)).digest();
    const b = createHash('sha256').update(secret).digest();
    if (!timingSafeEqual(a, b)) return json(401, { error: 'Não autorizado.' });
    return null; // null = autorizado
}

/** Normaliza uma linha de users (+ device opcional) para o formato de resposta. */
function adminUserPayload(row) {
    return {
        id: row.id,
        email: row.email,
        name: row.name,
        is_active: row.is_active,
        access_expires_at: row.access_expires_at,
        device_id: row.device_id ?? null,
        bound_at: row.bound_at ?? null,
        last_seen_at: row.last_seen_at ?? null
    };
}

const ADMIN_USER_SELECT = `
    SELECT u.id, u.email, u.name, u.is_active, u.access_expires_at,
           d.device_id, d.bound_at, d.last_seen_at
      FROM users u
      LEFT JOIN devices d ON d.user_id = u.id
`;

/** Traduz access_days do corpo em intervalo SQL. Devolve {ok, days} — days null = vitalício. */
function parseAccessDays(value) {
    if (value === undefined || value === null || value === 0 || value === 'lifetime') {
        return { ok: true, days: null };
    }
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0 || n > 36500) return { ok: false, days: null };
    return { ok: true, days: Math.floor(n) };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
```

- [ ] **Step 3: Adicionar os quatro handlers admin**

Inserir imediatamente antes do bloco `// Router` no fim do arquivo:

```js
// ---------------------------------------------------------------------------
// Rotas administrativas (consumidas só pelo servidor do LaranjaPay).
// A conta criada aqui NASCE ÓRFÃ: sem linha em `devices` e sem sessão. É isso
// que permite vender acesso — o primeiro login do comprador vincula o
// dispositivo dele (ver seção 4 do SISTEMA.md). Criar com device sintético
// travaria o comprador para sempre com DEVICE_MISMATCH.
// ---------------------------------------------------------------------------

async function handleAdminCreate(event) {
    const { email, password, name, access_days } = parseBody(event);

    if (!EMAIL_RE.test(String(email || ''))) return json(400, { error: 'E-mail inválido.' });
    if (!password || String(password).length < 8) {
        return json(400, { error: 'A senha precisa ter no mínimo 8 caracteres.' });
    }
    const parsed = parseAccessDays(access_days);
    if (!parsed.ok) {
        return json(400, { error: 'access_days inválido: use um número entre 1 e 36500, ou omita para vitalício.' });
    }

    const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (exists.rowCount > 0) return json(409, { error: 'E-mail já cadastrado.' });

    const hash = await hashPassword(String(password));
    const expiresSql = parsed.days === null ? null : `${parsed.days} days`;
    const inserted = await pool.query(
        `INSERT INTO users (email, name, password_hash, access_expires_at)
         VALUES ($1, $2, $3, CASE WHEN $4::text IS NULL THEN NULL ELSE now() + $4::interval END)
         RETURNING id, email, name, is_active, access_expires_at`,
        [email, name || null, hash, expiresSql]
    );

    await logAttempt(email, null, clientIp(event), true, 'admin_create');
    return json(201, { user: adminUserPayload(inserted.rows[0]) });
}

async function handleAdminList(event) {
    const raw = event.queryStringParameters?.ids || '';
    const ids = raw.split(',').map((s) => s.trim()).filter((s) => UUID_RE.test(s)).slice(0, 200);
    if (ids.length === 0) return json(200, { users: [] });

    const r = await pool.query(`${ADMIN_USER_SELECT} WHERE u.id = ANY($1::uuid[])`, [ids]);
    return json(200, { users: r.rows.map(adminUserPayload) });
}

async function handleAdminPatch(event, id) {
    if (!UUID_RE.test(id)) return json(400, { error: 'id inválido.' });
    const body = parseBody(event);

    const exists = await pool.query('SELECT 1 FROM users WHERE id = $1', [id]);
    if (exists.rowCount === 0) return json(404, { error: 'Conta não encontrada.' });

    if (body.unbind_device === true) {
        await pool.query('DELETE FROM devices WHERE user_id = $1', [id]);
        await logAttempt(null, null, clientIp(event), true, 'admin_unbind');
    } else if (body.lifetime === true) {
        await pool.query('UPDATE users SET access_expires_at = NULL, updated_at = now() WHERE id = $1', [id]);
    } else if (body.access_days !== undefined) {
        const parsed = parseAccessDays(body.access_days);
        if (!parsed.ok) return json(400, { error: 'access_days inválido: use um número entre 1 e 36500.' });
        if (parsed.days === null) {
            await pool.query('UPDATE users SET access_expires_at = NULL, updated_at = now() WHERE id = $1', [id]);
        } else {
            await pool.query(
                'UPDATE users SET access_expires_at = now() + $2::interval, updated_at = now() WHERE id = $1',
                [id, `${parsed.days} days`]
            );
        }
    } else if (typeof body.is_active === 'boolean') {
        await pool.query('UPDATE users SET is_active = $2, updated_at = now() WHERE id = $1', [id, body.is_active]);
    } else {
        return json(400, { error: 'Nada para atualizar: use access_days, lifetime, is_active ou unbind_device.' });
    }

    const r = await pool.query(`${ADMIN_USER_SELECT} WHERE u.id = $1`, [id]);
    return json(200, { user: adminUserPayload(r.rows[0]) });
}

async function handleAdminDelete(event, id) {
    if (!UUID_RE.test(id)) return json(400, { error: 'id inválido.' });
    // ON DELETE CASCADE limpa devices e sessions. Idempotente: apagar o que já
    // não existe também responde 200, para o retry do cliente não virar erro.
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    await logAttempt(null, null, clientIp(event), true, 'admin_delete');
    return json(200, { ok: true });
}
```

- [ ] **Step 4: Registrar as rotas no router e liberar os métodos no CORS**

No objeto `CORS` (início do arquivo), trocar as duas linhas:

```js
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Secret',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
```

No `handler`, logo depois da linha `if (path === '/api/logout' && method === 'POST') return await handleLogout(event);`:

```js
        // ----- rotas administrativas -----
        if (path === '/api/admin/users' || path.startsWith('/api/admin/users/')) {
            const denied = requireAdmin(event);
            if (denied) return denied;

            if (path === '/api/admin/users' && method === 'POST') return await handleAdminCreate(event);
            if (path === '/api/admin/users' && method === 'GET') return await handleAdminList(event);

            const id = path.slice('/api/admin/users/'.length);
            if (id && method === 'PATCH') return await handleAdminPatch(event, id);
            if (id && method === 'DELETE') return await handleAdminDelete(event, id);
        }
```

- [ ] **Step 5: Passar `ADMIN_SECRET` para a Lambda no deploy**

Em `deploy.sh`, trocar a linha do `--environment` por:

```bash
  --environment "Variables={DB_HOST=$DBHOST,DB_PORT=5432,DB_NAME=lovableauth,DB_USER=lovadmin,DB_PASSWORD=$DBPASS,TOKEN_SECRET=$TOKEN_SECRET,ADMIN_SECRET=$ADMIN_SECRET}" \
```

- [ ] **Step 6: Checagem de sintaxe antes de subir**

```bash
cd ~/Downloads/lovable-auth && node --check lambda/index.mjs
```
Esperado: nenhuma saída (sucesso). Qualquer erro de sintaxe aparece aqui e evita subir uma Lambda quebrada.

- [ ] **Step 7: Deploy**

```bash
cd ~/Downloads/lovable-auth && ./deploy.sh
```
Esperado: `Successful` nas duas etapas de update e a URL da API no fim. Se `aws` reclamar de credencial, pare e peça ao usuário: é ação de produção.

- [ ] **Step 8: Roteiro de verificação por `curl`**

```bash
cd ~/Downloads/lovable-auth && source .env.local
API="$API_BASE"
H="x-admin-secret: $ADMIN_SECRET"

# 0. sem segredo → 401
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API/api/admin/users" \
  -H 'Content-Type: application/json' -d '{"email":"x@y.com","password":"12345678"}'
# esperado: 401

# 1. cria (30 dias)
ID=$(curl -s -X POST "$API/api/admin/users" -H "$H" -H 'Content-Type: application/json' \
  -d '{"email":"teste-admin-1@exemplo.com","name":"Teste","password":"senhaforte123","access_days":30}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["user"]["id"])')
echo "$ID"                     # esperado: um UUID

# 2. email repetido → 409
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API/api/admin/users" -H "$H" \
  -H 'Content-Type: application/json' \
  -d '{"email":"teste-admin-1@exemplo.com","password":"senhaforte123"}'
# esperado: 409

# 3. lista: device_id deve ser null (conta órfã)
curl -s "$API/api/admin/users?ids=$ID" -H "$H"
# esperado: {"users":[{... "device_id":null ...}]}

# 4. vitalícia
curl -s -X PATCH "$API/api/admin/users/$ID" -H "$H" -H 'Content-Type: application/json' \
  -d '{"lifetime":true}'
# esperado: "access_expires_at":null

# 5. estende 7 dias
curl -s -X PATCH "$API/api/admin/users/$ID" -H "$H" -H 'Content-Type: application/json' \
  -d '{"access_days":7}'
# esperado: access_expires_at ~7 dias no futuro

# 6. desvincula (no-op numa conta órfã, mas não pode dar erro)
curl -s -X PATCH "$API/api/admin/users/$ID" -H "$H" -H 'Content-Type: application/json' \
  -d '{"unbind_device":true}'
# esperado: 200

# 7. login funciona e vincula device sintético (prova que a conta órfã é utilizável)
curl -s -X POST "$API/api/login" -H 'Content-Type: application/json' \
  -d '{"email":"teste-admin-1@exemplo.com","password":"senhaforte123","device_id":"dev_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}'
# esperado: 200 com token

# 8. deleta e confirma que sumiu
curl -s -X DELETE "$API/api/admin/users/$ID" -H "$H"        # esperado: {"ok":true}
curl -s "$API/api/admin/users?ids=$ID" -H "$H"               # esperado: {"users":[]}
```

Se o passo 7 falhar, **pare**: a conta órfã é a premissa de toda a venda.

- [ ] **Step 9: Commit no repositório lovable-auth**

```bash
cd ~/Downloads/lovable-auth
git add lambda/index.mjs deploy.sh
git commit -m "feat: rotas admin de contas (criar/listar/alterar/deletar)

Conta criada pela rota admin nasce sem device vinculado, para o primeiro
login do comprador assumir o vínculo. Guard por x-admin-secret com
comparação em tempo constante; sem ADMIN_SECRET no ambiente as rotas
respondem 503.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

Se o diretório não for um repositório git, pule o commit e apenas registre no relatório.

---

## Task 2: Schema e migration no LaranjaPay

**Files:**
- Create: `src/db/schema/lovable-accounts.ts`
- Modify: `src/db/schema/index.ts` (fim do arquivo)
- Modify: `src/db/schema/platform-settings.ts` (antes de `updatedAt`)
- Modify: `src/db/schema/link-plans.ts` (enum + coluna)
- Create: `migrations/0093_lovable_accounts.sql`
- Modify: `migrations/meta/_journal.json`
- Modify: `src/test/db.ts` (lista do TRUNCATE)
- Test: `src/services/lovable.test.ts` (criado aqui só com o smoke de schema; cresce na Task 5)

**Interfaces:**
- Consumes: nada do código novo.
- Produces:
  - `lovableAccounts` (tabela Drizzle) com colunas `id, userId, lovableUserId, email, name, accessExpiresAt, accessDays, source, status, failureReason, linkPaymentId, createdAt, updatedAt`
  - tipos `LovableAccount`, enums `lovableAccountSource` (`manual|sale`), `lovableAccountStatus` (`active|failed|deleted`)
  - `platformSettings.lovableFeeBps` (integer, default 2000), `platformSettings.lovableExtensionUrl` (text, default `''`)
  - `linkPlans.lovableAccessDays` (integer, nullable) e o valor `lovable_account` no enum `plan_delivery_type`

- [ ] **Step 1: Escrever o teste que falha**

Criar `src/services/lovable.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { sql } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lovableAccounts, platformSettings, linkPlans } from '@/db/schema';

describe('schema lovable', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lovable_accounts existe e aceita insert mínimo', async () => {
    const [u] = await testDb.execute(sql`
      INSERT INTO users (email, senha_hash, full_name, cpf)
      VALUES ('dono@x.com', 'x', 'Dono', '00000000000') RETURNING id
    `).then((r) => r as unknown as { id: string }[]);

    const [row] = await testDb.insert(lovableAccounts).values({
      userId: u.id, email: 'conta@lovable.com', accessDays: 30,
    }).returning();

    expect(row.source).toBe('manual');
    expect(row.status).toBe('active');
    expect(row.lovableUserId).toBeNull();
    expect(row.accessExpiresAt).toBeNull();
  });

  it('platform_settings tem os defaults de Lovable', async () => {
    const [row] = await testDb.insert(platformSettings).values({ id: 'global' }).returning();
    expect(row.lovableFeeBps).toBe(2000);
    expect(row.lovableExtensionUrl).toBe('');
  });

  it('link_plans aceita delivery_type lovable_account com dias de acesso', async () => {
    // o enum precisa aceitar o valor novo; a coluna precisa existir
    const cols = await testDb.execute(sql`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'link_plans' AND column_name = 'lovable_access_days'
    `);
    expect((cols as unknown as unknown[]).length).toBe(1);
    expect(linkPlans.lovableAccessDays).toBeDefined();
  });
});
```

Nota sobre o insert cru de `users`: os testes do repositório usam helpers próprios em alguns arquivos; aqui o SQL direto evita depender deles. Se `users` exigir outras colunas NOT NULL, ajuste o INSERT olhando `src/db/schema/users.ts` — o objetivo do teste é só ter um `user_id` válido para a FK.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/lovable.test.ts`
Esperado: FAIL — `lovableAccounts` não existe no módulo de schema (erro de import/typescript).

Se falhar com `DATABASE_URL_TEST not set`, o banco de teste não está configurado: verifique `.env.test` antes de seguir. Sem banco de teste, esta task não pode ser validada.

- [ ] **Step 3: Criar o schema `lovable-accounts.ts`**

```ts
import { pgTable, uuid, text, integer, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkPayments } from './payment-links';

/** manual = criada pelo dono no painel; sale = provisionada por um pagamento de link. */
export const lovableAccountSource = pgEnum('lovable_account_source', ['manual', 'sale']);

/** failed = o pagamento entrou mas a Lambda não respondeu; a linha fica no painel
 *  com botão de reenviar. deleted = apagada na Lambda, mantida aqui como histórico
 *  da venda (o extrato financeiro referencia o pagamento). */
export const lovableAccountStatus = pgEnum('lovable_account_status', ['active', 'failed', 'deleted']);

/** Posse das contas do lovable-auth. A Lambda não sabe quem é dono de quê: esta
 *  tabela é a ÚNICA fonte de autorização. Toda operação filtra por user_id antes
 *  de chamar a API admin. */
export const lovableAccounts = pgTable('lovable_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  /** id do usuário no banco do lovable-auth. Null enquanto status='failed'. */
  lovableUserId: uuid('lovable_user_id'),
  email: text('email').notNull(),
  name: text('name'),
  /** espelho do access_expires_at remoto, atualizado a cada listagem. Null = vitalício. */
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }),
  /** dias contratados/vendidos. Null = vitalício. */
  accessDays: integer('access_days'),
  source: lovableAccountSource('source').notNull().default('manual'),
  status: lovableAccountStatus('status').notNull().default('active'),
  failureReason: text('failure_reason'),
  linkPaymentId: uuid('link_payment_id').references(() => linkPayments.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('lovable_accounts_user_idx').on(t.userId, t.createdAt),
  /** Idempotência do provisionamento: webhook reentregue não cria segunda conta. */
  uniqPayment: unique('lovable_accounts_link_payment_unique').on(t.linkPaymentId),
}));

export type LovableAccount = typeof lovableAccounts.$inferSelect;
```

- [ ] **Step 4: Reexportar no índice do schema**

Acrescentar ao fim de `src/db/schema/index.ts`:

```ts
export * from './lovable-accounts';
```

- [ ] **Step 5: Colunas novas em `platform-settings.ts`**

Inserir imediatamente antes da linha `updatedAt: timestamp('updated_at', ...)`:

```ts
  // Créditos Infinitos Lovable (spec 2026-07-28): percentual retido pela plataforma
  // na venda de acesso por link, em basis points (2000 = 20%), e URL de download da
  // extensão usada no botão do painel e no email de entrega.
  lovableFeeBps: integer('lovable_fee_bps').notNull().default(2000),
  lovableExtensionUrl: text('lovable_extension_url').notNull().default(''),
```

`integer` e `text` já estão importados no arquivo.

- [ ] **Step 6: Enum e coluna em `link-plans.ts`**

Trocar a linha do enum:

```ts
export const planDeliveryType = pgEnum('plan_delivery_type', ['none', 'email_content', 'lovable_account']);
```

E acrescentar, logo depois de `deliveryEmailBody`:

```ts
  /** Dias de acesso vendidos quando deliveryType='lovable_account'. Null = vitalício. */
  lovableAccessDays: integer('lovable_access_days'),
```

`integer` já está importado.

- [ ] **Step 7: Escrever a migration**

Criar `migrations/0093_lovable_accounts.sql`:

```sql
CREATE TYPE "lovable_account_source" AS ENUM ('manual', 'sale');
CREATE TYPE "lovable_account_status" AS ENUM ('active', 'failed', 'deleted');

CREATE TABLE IF NOT EXISTS "lovable_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "lovable_user_id" uuid,
  "email" text NOT NULL,
  "name" text,
  "access_expires_at" timestamp with time zone,
  "access_days" integer,
  "source" "lovable_account_source" DEFAULT 'manual' NOT NULL,
  "status" "lovable_account_status" DEFAULT 'active' NOT NULL,
  "failure_reason" text,
  "link_payment_id" uuid REFERENCES "link_payments"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lovable_accounts_link_payment_unique" UNIQUE("link_payment_id")
);

CREATE INDEX IF NOT EXISTS "lovable_accounts_user_idx" ON "lovable_accounts" ("user_id","created_at");

ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "lovable_fee_bps" integer DEFAULT 2000 NOT NULL;
ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "lovable_extension_url" text DEFAULT '' NOT NULL;

ALTER TYPE "plan_delivery_type" ADD VALUE IF NOT EXISTS 'lovable_account';

ALTER TABLE "link_plans" ADD COLUMN IF NOT EXISTS "lovable_access_days" integer;
```

- [ ] **Step 8: Registrar a migration no journal**

Acrescentar ao array `entries` de `migrations/meta/_journal.json`, depois da entrada `0092_scripts`:

```json
  {
   "idx": 93,
   "version": "7",
   "when": 1785000000000,
   "tag": "0093_lovable_accounts",
   "breakpoints": true
  }
```

Confirme que o JSON continua válido:

```bash
python3 -c "import json;print(len(json.load(open('migrations/meta/_journal.json'))['entries']))"
```
Esperado: `94`.

- [ ] **Step 9: Incluir a tabela no TRUNCATE dos testes**

Em `src/test/db.ts`, na lista do `TRUNCATE TABLE`, acrescentar `lovable_accounts` **antes** de `users` (é filha de `users` e de `link_payments`; com `CASCADE` a ordem não trava, mas manter a convenção do arquivo). Trocar a linha:

```
      scripts
```
por:

```
      scripts, lovable_accounts
```

- [ ] **Step 10: Rodar o teste**

Run: `npx vitest run src/services/lovable.test.ts`
Esperado: PASS nos três casos.

Se `ALTER TYPE ... ADD VALUE` falhar dentro de transação (Postgres < 12 exige fora de bloco), rode a migration com `breakpoints` — o Drizzle já quebra por `--> statement-breakpoint`; se der erro, separe essa linha em `migrations/0094_plan_delivery_lovable.sql` com sua própria entrada no journal.

- [ ] **Step 11: Commit**

```bash
git add src/db/schema/lovable-accounts.ts src/db/schema/index.ts src/db/schema/platform-settings.ts \
        src/db/schema/link-plans.ts migrations/0093_lovable_accounts.sql migrations/meta/_journal.json \
        src/test/db.ts src/services/lovable.test.ts
git commit -m "feat(lovable): schema de contas, configs e plano de entrega

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 3: Configurações da plataforma (taxa e URL da extensão)

**Files:**
- Modify: `src/services/platform-settings.ts` (fim do arquivo)
- Test: `src/services/platform-settings.test.ts` (acrescentar um `describe`)

**Interfaces:**
- Consumes: `platformSettings.lovableFeeBps`, `platformSettings.lovableExtensionUrl` (Task 2)
- Produces:
  - `export interface LovableSettings { feeBps: number; extensionUrl: string }`
  - `export async function getLovableSettings(db: AnyDb): Promise<LovableSettings>`
  - `export async function setLovableSettings(db: DB, patch: Partial<LovableSettings>): Promise<void>`
  - Defaults sem linha `global`: `{ feeBps: 2000, extensionUrl: '' }`

- [ ] **Step 1: Escrever o teste que falha**

Acrescentar ao fim de `src/services/platform-settings.test.ts`:

```ts
describe('lovable settings', () => {
  it('sem linha global usa os defaults (20% e url vazia)', async () => {
    const { getLovableSettings } = await import('./platform-settings');
    expect(await getLovableSettings(testDb)).toEqual({ feeBps: 2000, extensionUrl: '' });
  });

  it('grava e lê patch parcial sem zerar o outro campo', async () => {
    const { getLovableSettings, setLovableSettings } = await import('./platform-settings');
    await setLovableSettings(testDb, { feeBps: 1500 });
    await setLovableSettings(testDb, { extensionUrl: 'https://x/ext.zip' });
    expect(await getLovableSettings(testDb)).toEqual({ feeBps: 1500, extensionUrl: 'https://x/ext.zip' });
  });

  it('recusa taxa fora de 0..10000', async () => {
    const { setLovableSettings } = await import('./platform-settings');
    await expect(setLovableSettings(testDb, { feeBps: -1 })).rejects.toThrow();
    await expect(setLovableSettings(testDb, { feeBps: 10001 })).rejects.toThrow();
  });
});
```

Verifique no topo do arquivo de teste que `testDb` e os hooks `beforeAll/beforeEach` já estão importados; se o arquivo usar outro nome de handle, siga o que já existe lá.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/platform-settings.test.ts -t lovable`
Esperado: FAIL — `getLovableSettings is not a function`.

- [ ] **Step 3: Implementar**

Acrescentar ao fim de `src/services/platform-settings.ts`:

```ts
export interface LovableSettings {
  /** percentual retido pela plataforma na venda de acesso Lovable, em basis points. */
  feeBps: number;
  /** URL de download da extensão. Vazia = botão desabilitado no painel. */
  extensionUrl: string;
}

const LOVABLE_DEFAULTS: LovableSettings = { feeBps: 2000, extensionUrl: '' };

/** Sem linha 'global' ainda = 20% e sem URL de extensão. */
export async function getLovableSettings(db: DB): Promise<LovableSettings> {
  const [r] = await db
    .select({ feeBps: platformSettings.lovableFeeBps, extensionUrl: platformSettings.lovableExtensionUrl })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'global'));
  return r ?? LOVABLE_DEFAULTS;
}

export async function setLovableSettings(db: DB, patch: Partial<LovableSettings>): Promise<void> {
  if (patch.feeBps !== undefined) {
    if (!Number.isInteger(patch.feeBps) || patch.feeBps < 0 || patch.feeBps > 10000) {
      throw new DomainError('taxa da plataforma inválida (0 a 10000 bps)', 'INVALID_LOVABLE_FEE');
    }
  }
  if (patch.extensionUrl !== undefined && patch.extensionUrl !== '' && !/^https:\/\//.test(patch.extensionUrl)) {
    throw new DomainError('URL da extensão precisa começar com https://', 'INVALID_EXTENSION_URL');
  }
  const current = await getLovableSettings(db);
  const next = { ...current, ...patch };
  const values = {
    id: 'global' as const,
    lovableFeeBps: next.feeBps,
    lovableExtensionUrl: next.extensionUrl,
    updatedAt: new Date(),
  };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: values });
}
```

`DomainError` e `eq` já estão importados no topo do arquivo.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/platform-settings.test.ts -t lovable`
Esperado: PASS (3 casos).

- [ ] **Step 5: Commit**

```bash
git add src/services/platform-settings.ts src/services/platform-settings.test.ts
git commit -m "feat(lovable): configs de taxa e URL da extensão em platform_settings

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 4: Client HTTP da API admin da Lambda

**Files:**
- Create: `src/lib/lovable/client.ts`
- Create: `src/lib/lovable/client.test.ts`
- Ação externa: variáveis de ambiente na Vercel

**Interfaces:**
- Consumes: rotas da Task 1.
- Produces:

```ts
export interface LovableUser {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  accessExpiresAt: Date | null;   // null = vitalício
  deviceId: string | null;        // null = conta órfã, ninguém logou ainda
  boundAt: Date | null;
  lastSeenAt: Date | null;
}
export interface AdminCreateArgs { email: string; name?: string | null; password: string; accessDays: number | null }
export interface AdminPatch { accessDays?: number | null; lifetime?: true; isActive?: boolean; unbindDevice?: true }
export async function adminCreateUser(args: AdminCreateArgs): Promise<LovableUser>
export async function adminListUsers(ids: string[]): Promise<LovableUser[]>
export async function adminPatchUser(id: string, patch: AdminPatch): Promise<LovableUser>
export async function adminDeleteUser(id: string): Promise<void>
```
  Erros: `DomainError` com código `LOVABLE_EMAIL_TAKEN` (409), `LOVABLE_NOT_FOUND` (404), `LOVABLE_BAD_REQUEST` (400), `LOVABLE_UNAVAILABLE` (rede, timeout, 5xx, 401, 503).

- [ ] **Step 1: Escrever o teste que falha**

Criar `src/lib/lovable/client.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DomainError } from '@/lib/errors';

const BASE = 'https://api.exemplo.test';

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

describe('lib/lovable/client', () => {
  beforeEach(() => {
    process.env.LOVABLE_API_BASE = BASE;
    process.env.LOVABLE_ADMIN_SECRET = 'segredo-de-teste';
    vi.resetModules();
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('adminCreateUser envia o segredo no header e converte a resposta', async () => {
    const f = mockFetch(201, {
      user: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'a@b.com', name: 'A', is_active: true,
        access_expires_at: '2026-09-01T00:00:00.000Z',
        device_id: null, bound_at: null, last_seen_at: null,
      },
    });
    vi.stubGlobal('fetch', f);
    const { adminCreateUser } = await import('./client');

    const user = await adminCreateUser({ email: 'a@b.com', name: 'A', password: 'senhaforte1', accessDays: 30 });

    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`${BASE}/api/admin/users`);
    expect((init as RequestInit).method).toBe('POST');
    expect((init as RequestInit).headers).toMatchObject({ 'x-admin-secret': 'segredo-de-teste' });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      email: 'a@b.com', name: 'A', password: 'senhaforte1', access_days: 30,
    });
    expect(user.accessExpiresAt).toBeInstanceOf(Date);
    expect(user.deviceId).toBeNull();
    expect(user.isActive).toBe(true);
  });

  it('accessDays null vira access_days null (vitalício)', async () => {
    const f = mockFetch(201, { user: { id: 'x', email: 'a@b.com', name: null, is_active: true, access_expires_at: null, device_id: null, bound_at: null, last_seen_at: null } });
    vi.stubGlobal('fetch', f);
    const { adminCreateUser } = await import('./client');
    const u = await adminCreateUser({ email: 'a@b.com', password: 'senhaforte1', accessDays: null });
    expect(JSON.parse(f.mock.calls[0][1].body).access_days).toBeNull();
    expect(u.accessExpiresAt).toBeNull();
  });

  it('409 vira DomainError LOVABLE_EMAIL_TAKEN', async () => {
    vi.stubGlobal('fetch', mockFetch(409, { error: 'E-mail já cadastrado.' }));
    const { adminCreateUser } = await import('./client');
    await expect(adminCreateUser({ email: 'a@b.com', password: 'senhaforte1', accessDays: null }))
      .rejects.toMatchObject({ code: 'LOVABLE_EMAIL_TAKEN' });
  });

  it('500 vira DomainError LOVABLE_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', mockFetch(500, { error: 'boom' }));
    const { adminListUsers } = await import('./client');
    await expect(adminListUsers(['x'])).rejects.toMatchObject({ code: 'LOVABLE_UNAVAILABLE' });
  });

  it('falha de rede vira LOVABLE_UNAVAILABLE, não vaza o erro cru', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    const { adminListUsers } = await import('./client');
    const err = await adminListUsers(['x']).catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.code).toBe('LOVABLE_UNAVAILABLE');
  });

  it('adminListUsers com lista vazia não chama a rede', async () => {
    const f = mockFetch(200, { users: [] });
    vi.stubGlobal('fetch', f);
    const { adminListUsers } = await import('./client');
    expect(await adminListUsers([])).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it('sem LOVABLE_ADMIN_SECRET no ambiente falha antes de chamar a rede', async () => {
    delete process.env.LOVABLE_ADMIN_SECRET;
    const f = mockFetch(200, { users: [] });
    vi.stubGlobal('fetch', f);
    const { adminListUsers } = await import('./client');
    await expect(adminListUsers(['x'])).rejects.toMatchObject({ code: 'LOVABLE_UNAVAILABLE' });
    expect(f).not.toHaveBeenCalled();
  });

  it('adminPatchUser monta PATCH no id e traduz o patch', async () => {
    const f = mockFetch(200, { user: { id: 'abc', email: 'a@b.com', name: null, is_active: true, access_expires_at: null, device_id: null, bound_at: null, last_seen_at: null } });
    vi.stubGlobal('fetch', f);
    const { adminPatchUser } = await import('./client');
    await adminPatchUser('abc', { unbindDevice: true });
    expect(f.mock.calls[0][0]).toBe(`${BASE}/api/admin/users/abc`);
    expect(f.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ unbind_device: true });
  });

  it('adminDeleteUser usa DELETE e não devolve nada', async () => {
    const f = mockFetch(200, { ok: true });
    vi.stubGlobal('fetch', f);
    const { adminDeleteUser } = await import('./client');
    await expect(adminDeleteUser('abc')).resolves.toBeUndefined();
    expect(f.mock.calls[0][1].method).toBe('DELETE');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/lovable/client.test.ts`
Esperado: FAIL — `Cannot find module './client'`.

- [ ] **Step 3: Implementar o client**

Criar `src/lib/lovable/client.ts`:

```ts
import { DomainError } from '@/lib/errors';

/** Client HTTP da API administrativa da Lambda `lovable-auth`.
 *
 *  SERVER-ONLY: lê LOVABLE_ADMIN_SECRET do ambiente. Nunca importe este módulo em
 *  código alcançável pelo bundle do cliente — o acesso passa sempre por
 *  `src/lib/api/lovable.functions.ts`.
 *
 *  Este arquivo NÃO tem regra de negócio: não checa posse, não gera senha, não
 *  grava nada. Só traduz HTTP em tipos e erros. As regras vivem em
 *  `src/services/lovable.ts`. */

const TIMEOUT_MS = 15_000;

export interface LovableUser {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  /** null = acesso vitalício */
  accessExpiresAt: Date | null;
  /** null = conta órfã: ninguém logou ainda, o próximo dispositivo assume o vínculo */
  deviceId: string | null;
  boundAt: Date | null;
  lastSeenAt: Date | null;
}

export interface AdminCreateArgs {
  email: string;
  name?: string | null;
  password: string;
  /** null = vitalício */
  accessDays: number | null;
}

export interface AdminPatch {
  accessDays?: number | null;
  lifetime?: true;
  isActive?: boolean;
  unbindDevice?: true;
}

interface RawUser {
  id: string;
  email: string;
  name: string | null;
  is_active: boolean;
  access_expires_at: string | null;
  device_id: string | null;
  bound_at: string | null;
  last_seen_at: string | null;
}

function toDate(v: string | null): Date | null {
  return v ? new Date(v) : null;
}

function mapUser(r: RawUser): LovableUser {
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    isActive: r.is_active,
    accessExpiresAt: toDate(r.access_expires_at),
    deviceId: r.device_id,
    boundAt: toDate(r.bound_at),
    lastSeenAt: toDate(r.last_seen_at),
  };
}

function unavailable(detail: string): DomainError {
  return new DomainError(`serviço Lovable indisponível (${detail})`, 'LOVABLE_UNAVAILABLE');
}

async function call(path: string, init: { method: string; body?: unknown }): Promise<unknown> {
  const base = process.env.LOVABLE_API_BASE;
  const secret = process.env.LOVABLE_ADMIN_SECRET;
  if (!base || !secret) throw unavailable('não configurado');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init.method,
      headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
  } catch {
    throw unavailable('rede');
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.ok) return data;

  if (res.status === 409) throw new DomainError('este e-mail já tem conta Lovable', 'LOVABLE_EMAIL_TAKEN');
  if (res.status === 404) throw new DomainError('conta Lovable não encontrada', 'LOVABLE_NOT_FOUND');
  if (res.status === 400) throw new DomainError(data.error ?? 'requisição inválida', 'LOVABLE_BAD_REQUEST');
  throw unavailable(`HTTP ${res.status}`);
}

export async function adminCreateUser(args: AdminCreateArgs): Promise<LovableUser> {
  const data = (await call('/api/admin/users', {
    method: 'POST',
    body: {
      email: args.email,
      name: args.name ?? null,
      password: args.password,
      access_days: args.accessDays,
    },
  })) as { user: RawUser };
  return mapUser(data.user);
}

export async function adminListUsers(ids: string[]): Promise<LovableUser[]> {
  if (ids.length === 0) return [];
  const data = (await call(`/api/admin/users?ids=${encodeURIComponent(ids.join(','))}`, {
    method: 'GET',
  })) as { users: RawUser[] };
  return data.users.map(mapUser);
}

export async function adminPatchUser(id: string, patch: AdminPatch): Promise<LovableUser> {
  const body: Record<string, unknown> = {};
  if (patch.unbindDevice) body.unbind_device = true;
  else if (patch.lifetime) body.lifetime = true;
  else if (patch.accessDays !== undefined) body.access_days = patch.accessDays;
  else if (patch.isActive !== undefined) body.is_active = patch.isActive;

  const data = (await call(`/api/admin/users/${id}`, { method: 'PATCH', body })) as { user: RawUser };
  return mapUser(data.user);
}

export async function adminDeleteUser(id: string): Promise<void> {
  await call(`/api/admin/users/${id}`, { method: 'DELETE' });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/lovable/client.test.ts`
Esperado: PASS (9 casos).

- [ ] **Step 5: Configurar as variáveis de ambiente**

Local (`.env` na raiz do projeto — confirme que `.env` está no `.gitignore` antes):

```bash
grep -q '^\.env$' .gitignore && echo "ok, .env ignorado"
```

Acrescente ao `.env`:

```
LOVABLE_API_BASE=https://cfd5ogonu8.execute-api.us-east-1.amazonaws.com
LOVABLE_ADMIN_SECRET=<o mesmo segredo gerado na Task 1>
```

Na Vercel (projeto `ultracash`), para os três ambientes:

```bash
printf '%s' 'https://cfd5ogonu8.execute-api.us-east-1.amazonaws.com' | npx vercel env add LOVABLE_API_BASE production
printf '%s' '<segredo>' | npx vercel env add LOVABLE_ADMIN_SECRET production
```
Repita trocando `production` por `preview` e `development`. Confirme com `npx vercel env ls | grep LOVABLE` — devem aparecer as duas, e `LOVABLE_ADMIN_SECRET` marcada como Sensitive/Encrypted.

- [ ] **Step 6: Commit**

```bash
git add src/lib/lovable/client.ts src/lib/lovable/client.test.ts
git commit -m "feat(lovable): client HTTP da API admin da Lambda

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 5: Serviço `lovable.ts` — CRUD manual com checagem de posse

**Files:**
- Create: `src/services/lovable.ts`
- Modify: `src/services/lovable.test.ts` (criado na Task 2; acrescenta os describes novos)

**Interfaces:**
- Consumes: `lovableAccounts` (Task 2), `getLovableSettings` (Task 3), `adminCreateUser`/`adminListUsers`/`adminPatchUser`/`adminDeleteUser` + `LovableUser` (Task 4)
- Produces:

```ts
export interface ContaResumo {
  id: string;
  email: string;
  name: string | null;
  accessExpiresAt: Date | null;
  source: 'manual' | 'sale';
  status: 'active' | 'failed' | 'deleted';
  failureReason: string | null;
  deviceBound: boolean;
  lastSeenAt: Date | null;
  createdAt: Date;
}
export function gerarSenha(): string
export async function criarConta(db: DB, args: { userId: string; email: string; name?: string | null; password?: string | null; accessDays: number | null }): Promise<{ conta: ContaResumo; password: string }>
export async function listarContas(db: DB, userId: string): Promise<{ contas: ContaResumo[]; stale: boolean }>
export async function estenderAcesso(db: DB, args: { userId: string; id: string; accessDays: number | null }): Promise<ContaResumo>
export async function desvincularDispositivo(db: DB, args: { userId: string; id: string }): Promise<ContaResumo>
export async function deletarConta(db: DB, args: { userId: string; id: string }): Promise<void>
```

- [ ] **Step 1: Escrever os testes que falham**

Acrescentar a `src/services/lovable.test.ts` (mantendo o describe de schema já existente):

```ts
import { vi } from 'vitest';

vi.mock('@/lib/lovable/client', () => ({
  adminCreateUser: vi.fn(),
  adminListUsers: vi.fn(),
  adminPatchUser: vi.fn(),
  adminDeleteUser: vi.fn(),
}));

import * as client from '@/lib/lovable/client';
import {
  gerarSenha, criarConta, listarContas, estenderAcesso, desvincularDispositivo, deletarConta,
} from './lovable';
import { DomainError, NotFoundError } from '@/lib/errors';

const LOVABLE_ID = '22222222-2222-2222-2222-222222222222';

function fakeUser(over: Partial<client.LovableUser> = {}): client.LovableUser {
  return {
    id: LOVABLE_ID, email: 'conta@lovable.com', name: 'Conta', isActive: true,
    accessExpiresAt: null, deviceId: null, boundAt: null, lastSeenAt: null, ...over,
  };
}

/** Cria um usuário LaranjaPay e devolve o id. */
async function criarDono(email = 'dono@x.com'): Promise<string> {
  const rows = await testDb.execute(sql`
    INSERT INTO users (email, senha_hash, full_name, cpf)
    VALUES (${email}, 'x', 'Dono', '00000000000') RETURNING id
  `);
  return (rows as unknown as { id: string }[])[0].id;
}

describe('services/lovable — contas manuais', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('gerarSenha devolve senha de pelo menos 12 caracteres, diferente a cada chamada', () => {
    const a = gerarSenha();
    const b = gerarSenha();
    expect(a.length).toBeGreaterThanOrEqual(12);
    expect(a).not.toBe(b);
  });

  it('criarConta chama a Lambda, grava a posse e devolve a senha uma vez', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ accessExpiresAt: new Date('2026-09-01') }));

    const { conta, password } = await criarConta(testDb, {
      userId: dono, email: 'conta@lovable.com', name: 'Conta', accessDays: 30,
    });

    expect(client.adminCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'conta@lovable.com', accessDays: 30 }),
    );
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(conta.source).toBe('manual');
    expect(conta.status).toBe('active');

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.userId).toBe(dono);
    expect(row.lovableUserId).toBe(LOVABLE_ID);
    // a senha NUNCA é persistida
    expect(JSON.stringify(row)).not.toContain(password);
  });

  it('criarConta usa a senha informada quando ela vem preenchida', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { password } = await criarConta(testDb, {
      userId: dono, email: 'c@l.com', password: 'minhasenha123', accessDays: null,
    });
    expect(password).toBe('minhasenha123');
    expect(vi.mocked(client.adminCreateUser).mock.calls[0][0].password).toBe('minhasenha123');
  });

  it('criarConta recusa senha curta sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', password: 'curta', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta recusa email inválido sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'nao-e-email', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta não grava nada se a Lambda falhar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', accessDays: null })).rejects.toThrow();
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(0);
  });

  it('listarContas enriquece com o estado remoto e some com contas de outro dono', async () => {
    const dono = await criarDono('a@x.com');
    const outro = await criarDono('b@x.com');
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    await criarConta(testDb, { userId: outro, email: 'dele@l.com', accessDays: 30 });

    vi.mocked(client.adminListUsers).mockResolvedValue([
      fakeUser({ deviceId: 'dev_abc', lastSeenAt: new Date('2026-07-20') }),
    ]);

    const { contas, stale } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(1);
    expect(contas[0].email).toBe('minha@l.com');
    expect(contas[0].deviceBound).toBe(true);
    expect(stale).toBe(false);
  });

  it('listarContas marca stale quando a Lambda está fora, sem estourar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));

    const { contas, stale } = await listarContas(testDb, dono);
    expect(stale).toBe(true);
    expect(contas).toHaveLength(1);
    expect(contas[0].deviceBound).toBe(false);
  });

  it('estenderAcesso de conta de outro dono dá NotFoundError e não chama a Lambda', async () => {
    const dono = await criarDono('a@x.com');
    const invasor = await criarDono('b@x.com');
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });

    await expect(estenderAcesso(testDb, { userId: invasor, id: conta.id, accessDays: 90 }))
      .rejects.toBeInstanceOf(NotFoundError);
    expect(client.adminPatchUser).not.toHaveBeenCalled();
  });

  it('estenderAcesso com accessDays null pede vitalício', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ accessExpiresAt: null }));

    const out = await estenderAcesso(testDb, { userId: dono, id: conta.id, accessDays: null });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { lifetime: true });
    expect(out.accessExpiresAt).toBeNull();
  });

  it('desvincularDispositivo repassa unbindDevice', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ deviceId: null }));

    const out = await desvincularDispositivo(testDb, { userId: dono, id: conta.id });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { unbindDevice: true });
    expect(out.deviceBound).toBe(false);
  });

  it('deletarConta apaga na Lambda e marca deleted localmente (some da lista)', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockResolvedValue([]);

    await deletarConta(testDb, { userId: dono, id: conta.id });

    expect(client.adminDeleteUser).toHaveBeenCalledWith(LOVABLE_ID);
    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('deleted');
    const { contas } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(0);
  });
});
```

Ajuste os imports do topo do arquivo para incluir `lovableAccounts` e `sql` se ainda não estiverem lá.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/lovable.test.ts`
Esperado: FAIL — `Cannot find module './lovable'`.

- [ ] **Step 3: Implementar o serviço**

Criar `src/services/lovable.ts`:

```ts
import { randomBytes } from 'node:crypto';
import { and, desc, eq, ne } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { lovableAccounts, type LovableAccount } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import type { LovableUser } from '@/lib/lovable/client';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

export interface ContaResumo {
  id: string;
  email: string;
  name: string | null;
  accessExpiresAt: Date | null;
  source: 'manual' | 'sale';
  status: 'active' | 'failed' | 'deleted';
  failureReason: string | null;
  /** true = alguém já logou e o dispositivo ficou preso a esta conta, para sempre. */
  deviceBound: boolean;
  lastSeenAt: Date | null;
  createdAt: Date;
}

/** Senha aleatória de 16 caracteres base64url (96 bits). `randomBytes`, nunca Math.random. */
export function gerarSenha(): string {
  return randomBytes(12).toString('base64url');
}

function toResumo(row: LovableAccount, remoto?: LovableUser | null): ContaResumo {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    accessExpiresAt: remoto ? remoto.accessExpiresAt : row.accessExpiresAt,
    source: row.source,
    status: row.status,
    failureReason: row.failureReason,
    deviceBound: remoto ? remoto.deviceId !== null : false,
    lastSeenAt: remoto?.lastSeenAt ?? null,
    createdAt: row.createdAt,
  };
}

/** Carrega a conta GARANTINDO que ela pertence a `userId`. Toda operação passa por aqui:
 *  a Lambda não autoriza nada, a posse é responsabilidade exclusiva deste lado. */
async function carregarPropria(db: DB, userId: string, id: string): Promise<LovableAccount> {
  const [row] = await db.select().from(lovableAccounts)
    .where(and(eq(lovableAccounts.id, id), eq(lovableAccounts.userId, userId)));
  if (!row) throw new NotFoundError('conta Lovable não encontrada');
  return row;
}

export interface CriarContaArgs {
  userId: string;
  email: string;
  name?: string | null;
  /** ausente/null = gera uma senha aleatória */
  password?: string | null;
  /** null = vitalício */
  accessDays: number | null;
}

export async function criarConta(
  db: DB,
  args: CriarContaArgs,
): Promise<{ conta: ContaResumo; password: string }> {
  const email = args.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new DomainError('e-mail inválido', 'INVALID_EMAIL');
  if (args.password != null && args.password.length < MIN_PASSWORD) {
    throw new DomainError('a senha precisa ter no mínimo 8 caracteres', 'WEAK_PASSWORD');
  }
  if (args.accessDays !== null && (!Number.isInteger(args.accessDays) || args.accessDays < 1 || args.accessDays > 36500)) {
    throw new DomainError('dias de acesso inválidos (1 a 36500, ou vitalício)', 'INVALID_ACCESS_DAYS');
  }

  const password = args.password ?? gerarSenha();

  // A Lambda vem primeiro: se ela recusar (e-mail duplicado, fora do ar), nada é gravado
  // e o usuário pode tentar de novo sem lixo no banco.
  const { adminCreateUser } = await import('@/lib/lovable/client');
  const remoto = await adminCreateUser({
    email, name: args.name ?? null, password, accessDays: args.accessDays,
  });

  const [row] = await db.insert(lovableAccounts).values({
    userId: args.userId,
    lovableUserId: remoto.id,
    email: remoto.email,
    name: remoto.name,
    accessExpiresAt: remoto.accessExpiresAt,
    accessDays: args.accessDays,
    source: 'manual',
    status: 'active',
  }).returning();

  return { conta: toResumo(row, remoto), password };
}

/** Lista as contas do dono, enriquecidas com o estado real da Lambda.
 *  `stale: true` = a Lambda não respondeu; devolvemos o espelho local e a UI avisa
 *  que a validade pode estar desatualizada. Listar nunca estoura por isso. */
export async function listarContas(
  db: DB,
  userId: string,
): Promise<{ contas: ContaResumo[]; stale: boolean }> {
  const rows = await db.select().from(lovableAccounts)
    .where(and(eq(lovableAccounts.userId, userId), ne(lovableAccounts.status, 'deleted')))
    .orderBy(desc(lovableAccounts.createdAt));

  const ids = rows.map((r) => r.lovableUserId).filter((v): v is string => v !== null);
  let remotos = new Map<string, LovableUser>();
  let stale = false;
  if (ids.length > 0) {
    try {
      const { adminListUsers } = await import('@/lib/lovable/client');
      remotos = new Map((await adminListUsers(ids)).map((u) => [u.id, u]));
    } catch {
      stale = true;
    }
  }

  return {
    contas: rows.map((r) => toResumo(r, r.lovableUserId ? remotos.get(r.lovableUserId) : null)),
    stale,
  };
}

/** `accessDays: null` = tornar vitalícia. */
export async function estenderAcesso(
  db: DB,
  args: { userId: string; id: string; accessDays: number | null },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (!row.lovableUserId) throw new DomainError('conta ainda não provisionada', 'LOVABLE_NOT_PROVISIONED');
  if (args.accessDays !== null && (!Number.isInteger(args.accessDays) || args.accessDays < 1 || args.accessDays > 36500)) {
    throw new DomainError('dias de acesso inválidos (1 a 36500, ou vitalício)', 'INVALID_ACCESS_DAYS');
  }

  const { adminPatchUser } = await import('@/lib/lovable/client');
  const remoto = await adminPatchUser(
    row.lovableUserId,
    args.accessDays === null ? { lifetime: true } : { accessDays: args.accessDays },
  );

  const [updated] = await db.update(lovableAccounts)
    .set({ accessExpiresAt: remoto.accessExpiresAt, accessDays: args.accessDays, updatedAt: new Date() })
    .where(eq(lovableAccounts.id, row.id)).returning();
  return toResumo(updated, remoto);
}

/** Libera a conta para o próximo dispositivo que logar. É o único jeito de destravar
 *  alguém que trocou de máquina — o vínculo é permanente por design. */
export async function desvincularDispositivo(
  db: DB,
  args: { userId: string; id: string },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (!row.lovableUserId) throw new DomainError('conta ainda não provisionada', 'LOVABLE_NOT_PROVISIONED');

  const { adminPatchUser } = await import('@/lib/lovable/client');
  const remoto = await adminPatchUser(row.lovableUserId, { unbindDevice: true });
  return toResumo(row, remoto);
}

/** Apaga na Lambda e marca `deleted` localmente — a linha fica como histórico da venda
 *  (o pagamento no extrato aponta para ela) mas some da listagem. */
export async function deletarConta(db: DB, args: { userId: string; id: string }): Promise<void> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (row.lovableUserId) {
    const { adminDeleteUser } = await import('@/lib/lovable/client');
    await adminDeleteUser(row.lovableUserId);
  }
  await db.update(lovableAccounts)
    .set({ status: 'deleted', updatedAt: new Date() })
    .where(eq(lovableAccounts.id, row.id));
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/lovable.test.ts`
Esperado: PASS (schema 3 + contas 12).

- [ ] **Step 5: Commit**

```bash
git add src/services/lovable.ts src/services/lovable.test.ts
git commit -m "feat(lovable): serviço de contas com checagem de posse

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 6: Plano de entrega Lovable e override de taxa no checkout

**Files:**
- Modify: `src/services/link-plans.ts:6-20` (`CriarPlanoArgs`), `:38-56` (`criarPlano`)
- Modify: `src/services/payment-link.ts:35-45` (`PlanoInput`), `:110-142` (`buildPlanoRows`, `CriarPlanoArgsSemLink`), `:576-590` (cálculo de taxa em `criarCheckoutCobranca`)
- Test: `src/services/payment-link.test.ts` (novo describe no fim)

**Interfaces:**
- Consumes: `getLovableSettings` (Task 3), enum e coluna de `link_plans` (Task 2)
- Produces:
  - `PlanoInput.deliveryType` e `CriarPlanoArgs.deliveryType` passam a aceitar `'lovable_account'`
  - `PlanoInput.lovableAccessDays?: number | null` e `CriarPlanoArgs.lovableAccessDays?: number | null`
  - Comportamento: quando o plano pago tem `deliveryType === 'lovable_account'`, a taxa do cash-in usa `{ percentBps: settings.feeBps, fixedCents: 0 }`

**Contexto:** `criarCheckoutCobranca` é a função que o checkout público chama quando o comprador clica em pagar. Ela resolve o preço, calcula a taxa, cria a `cobranca` e a linha em `link_payments`. `feeMode` do link decide se a taxa sai de dentro do valor (`absorb`, via `cashInFace`) ou é somada ao pagador (`pass`, via `cashInNet`). O override só troca a `FeeSchedule` usada — os dois modos continuam funcionando.

- [ ] **Step 1: Escrever o teste que falha**

Acrescentar ao fim de `src/services/payment-link.test.ts`:

```ts
describe('taxa do plano Lovable', () => {
  it('plano lovable_account usa a taxa da plataforma (20%) em vez da taxa do usuário', async () => {
    const userId = await criarUsuarioComConta();   // helper já existente neste arquivo
    const { link, planos } = await criarLink(testDb, {
      userId,
      title: 'Créditos Infinitos Lovable — 30 dias',
      emailFieldMode: 'required',
      planos: [{
        name: null, priceMode: 'fixed', amountCents: 10_000,
        deliveryType: 'lovable_account', lovableAccessDays: 30,
      }],
    });
    expect(planos[0].lovableAccessDays).toBe(30);

    const res = await criarCheckoutCobranca(testDb, pixFake, {
      slug: link.slug, planId: planos[0].id, payerName: 'Comprador', payerEmail: 'c@x.com',
    });

    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, res.cobrancaId));
    expect(cob.valorBaseCents).toBe(10_000);
    expect(cob.taxaCents).toBe(2_000);       // 20% exatos, sem parte fixa
    expect(cob.liquidoCents).toBe(8_000);
  });

  it('plano comum continua usando a taxa configurada do usuário', async () => {
    const userId = await criarUsuarioComConta();
    const { link, planos } = await criarLink(testDb, {
      userId, title: 'Produto comum',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10_000, deliveryType: 'none' }],
    });
    const res = await criarCheckoutCobranca(testDb, pixFake, {
      slug: link.slug, planId: planos[0].id, payerName: 'Comprador',
    });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, res.cobrancaId));
    expect(cob.taxaCents).not.toBe(2_000);   // taxa default do repo: 2% + R$0,50
  });

  it('a taxa da plataforma é a configurada, não a constante 20%', async () => {
    const { setLovableSettings } = await import('./platform-settings');
    await setLovableSettings(testDb, { feeBps: 1000 });
    const userId = await criarUsuarioComConta();
    const { link, planos } = await criarLink(testDb, {
      userId, title: 'Lovable 10%', emailFieldMode: 'required',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10_000, deliveryType: 'lovable_account', lovableAccessDays: 7 }],
    });
    const res = await criarCheckoutCobranca(testDb, pixFake, {
      slug: link.slug, planId: planos[0].id, payerName: 'C', payerEmail: 'c@x.com',
    });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, res.cobrancaId));
    expect(cob.taxaCents).toBe(1_000);
  });
});
```

Antes de rodar, abra `src/services/payment-link.test.ts` e reaproveite os helpers que já existem lá (o nome do helper de usuário e o mock do provedor PIX podem diferir de `criarUsuarioComConta`/`pixFake`). Não crie helpers duplicados: use os do arquivo.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/payment-link.test.ts -t "taxa do plano Lovable"`
Esperado: FAIL — TypeScript recusa `deliveryType: 'lovable_account'` / `lovableAccessDays` não existe no tipo.

- [ ] **Step 3: Estender os tipos de plano**

Em `src/services/link-plans.ts`, em `CriarPlanoArgs`, trocar a linha do `deliveryType` e acrescentar a nova:

```ts
  deliveryType: 'none' | 'email_content' | 'lovable_account';
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
  /** Só para deliveryType='lovable_account'. Null = acesso vitalício. */
  lovableAccessDays?: number | null;
```

Em `criarPlano`, acrescentar ao objeto de `values` (depois de `deliveryEmailBody`):

```ts
    lovableAccessDays: args.deliveryType === 'lovable_account' ? (args.lovableAccessDays ?? null) : null,
```

Em `src/services/payment-link.ts`, aplicar exatamente as mesmas duas mudanças em `PlanoInput` (linha 41) e em `CriarPlanoArgsSemLink` (linha ~128), e acrescentar `lovableAccessDays: p.lovableAccessDays,` ao objeto devolvido por `buildPlanoRows`.

- [ ] **Step 4: Implementar o override de taxa**

Em `src/services/payment-link.ts`, dentro de `criarCheckoutCobranca`, substituir o bloco que hoje é:

```ts
    const { resolveFeeConfig } = await import("@/services/fee");
    const feeCfg = await resolveFeeConfig(tx, l.userId);
    const result =
      l.feeMode === "pass" ? cashInNet(base, feeCfg.cashIn) : cashInFace(base, feeCfg.cashIn);
    const custoGatewayCents = fee(result.payerPaysCents, feeCfg.supplierCashIn);
```

por:

```ts
    const { resolveFeeConfig } = await import("@/services/fee");
    const feeCfg = await resolveFeeConfig(tx, l.userId);

    // Venda de acesso Lovable tem margem própria da plataforma (spec 2026-07-28):
    // a taxa é percentual puro, configurável no admin, e SUBSTITUI a taxa de cash-in
    // do usuário. `custoGatewayCents` continua vindo do supplier: é custo real do
    // provedor PIX, não margem.
    const [planoPago] = planId
      ? await tx.select({ deliveryType: linkPlans.deliveryType }).from(linkPlans).where(eq(linkPlans.id, planId))
      : [];
    let cashInSchedule = feeCfg.cashIn;
    if (planoPago?.deliveryType === "lovable_account") {
      const { getLovableSettings } = await import("@/services/platform-settings");
      const { feeBps } = await getLovableSettings(tx);
      cashInSchedule = { percentBps: feeBps, fixedCents: 0 };
    }

    const result =
      l.feeMode === "pass" ? cashInNet(base, cashInSchedule) : cashInFace(base, cashInSchedule);
    const custoGatewayCents = fee(result.payerPaysCents, feeCfg.supplierCashIn);
```

`linkPlans` e `eq` já estão importados no arquivo. Se o TypeScript reclamar do tipo de `tx` em `getLovableSettings`, alargue a assinatura em `platform-settings.ts` de `db: DB` para `db: DB | Tx` importando `Tx` de `@/db/client` — é o mesmo padrão de `resolveFeeConfig`.

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/services/payment-link.test.ts`
Esperado: PASS, incluindo os 3 casos novos **e** todos os antigos (o override não pode mudar plano comum).

- [ ] **Step 6: Rodar a suíte de link-plans para garantir que nada quebrou**

Run: `npx vitest run src/services/link-plans.test.ts`
Esperado: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/services/link-plans.ts src/services/payment-link.ts src/services/payment-link.test.ts
git commit -m "feat(lovable): plano de entrega lovable_account com taxa própria da plataforma

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 7: Provisionamento na venda + email de credencial

**Files:**
- Modify: `src/lib/email/templates.ts` (função nova, perto de `deliveryEmail`)
- Modify: `src/lib/email/send.ts` (wrapper novo, perto de `sendDeliveryEmail`)
- Modify: `src/services/lovable.ts` (funções `provisionarVenda` e `reenviarProvisionamento`)
- Modify: `src/services/payment-link.ts:772-800` (`sendDeliveryForLinkPayment`)
- Test: `src/lib/email/templates.test.ts`, `src/services/lovable.test.ts`

**Interfaces:**
- Consumes: `criarConta`/`gerarSenha`/`ContaResumo` (Task 5), `getLovableSettings` (Task 3), `linkPlans.lovableAccessDays` (Task 6)
- Produces:
  - `lovableCredentialEmail(args: { email: string; password: string; accessExpiresAt: Date | null; extensionUrl: string; buyerName: string | null }): EmailContent`
  - `sendLovableCredentialEmail(to: string, args: Parameters<typeof lovableCredentialEmail>[0]): Promise<void>`
  - `provisionarVenda(db: DB, args: { linkPaymentId: string }): Promise<void>` — idempotente, nunca lança
  - `reenviarProvisionamento(db: DB, args: { userId: string; id: string }): Promise<ContaResumo>`

- [ ] **Step 1: Escrever o teste do template**

Acrescentar a `src/lib/email/templates.test.ts`:

```ts
import { lovableCredentialEmail } from './templates';

describe('lovableCredentialEmail', () => {
  it('traz email, senha, validade e link da extensão', () => {
    const t = lovableCredentialEmail({
      email: 'comprador@x.com', password: 'Segr3d0Forte',
      accessExpiresAt: new Date('2026-09-01T00:00:00Z'),
      extensionUrl: 'https://cdn/ext.zip', buyerName: 'João',
    });
    expect(t.html).toContain('comprador@x.com');
    expect(t.html).toContain('Segr3d0Forte');
    expect(t.html).toContain('01/09/2026');
    expect(t.html).toContain('https://cdn/ext.zip');
    expect(t.text).toContain('Segr3d0Forte');
  });

  it('mostra "Vitalício" quando não há expiração', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: 'https://cdn/ext.zip', buyerName: null,
    });
    expect(t.html).toContain('Vitalício');
  });

  it('avisa que o primeiro login trava o dispositivo', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: '', buyerName: null,
    });
    expect(t.html.toLowerCase()).toContain('primeiro');
    expect(t.html.toLowerCase()).toContain('dispositivo');
  });

  it('omite o botão quando não há URL de extensão configurada', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: '', buyerName: null,
    });
    expect(t.html).not.toContain('href=""');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/email/templates.test.ts -t lovableCredentialEmail`
Esperado: FAIL — `lovableCredentialEmail is not exported`.

- [ ] **Step 3: Implementar o template**

Acrescentar a `src/lib/email/templates.ts`, logo depois de `deliveryEmail`:

```ts
/** Email de entrega da conta Lovable vendida por link de pagamento.
 *  O aviso do vínculo de dispositivo é obrigatório: o primeiro login prende a conta
 *  àquela máquina para sempre, e só o dono consegue desfazer pelo painel. */
export function lovableCredentialEmail(args: {
  email: string;
  password: string;
  accessExpiresAt: Date | null;
  extensionUrl: string;
  buyerName: string | null;
}): EmailContent {
  const nome = args.buyerName ?? 'Cliente';
  const validade = args.accessExpiresAt
    ? args.accessExpiresAt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : 'Vitalício';

  const credencial = `
    <div style="background:#111;border:1px solid #2a2a2a;border-radius:12px;padding:16px;margin:8px 0;">
      <div style="color:#9a9a9a;font-size:12px;">E-mail</div>
      <div style="color:#fff;font-size:16px;font-weight:600;">${args.email}</div>
      <div style="color:#9a9a9a;font-size:12px;margin-top:12px;">Senha</div>
      <div style="color:#FF6A00;font-size:16px;font-weight:700;font-family:monospace;">${args.password}</div>
      <div style="color:#9a9a9a;font-size:12px;margin-top:12px;">Validade do acesso</div>
      <div style="color:#fff;font-size:16px;font-weight:600;">${validade}</div>
    </div>`;

  const botao = args.extensionUrl
    ? `<p style="margin:20px 0;"><a href="${args.extensionUrl}" style="background:#FF6A00;color:#050505;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none;display:inline-block;">Baixar a extensão</a></p>`
    : '';

  const html = contentShell({
    preheader: 'Sua conta dos Créditos Infinitos Lovable está pronta.',
    title: 'Sua conta está pronta!',
    iconEmoji: '⚡',
    iconColor: '#FF6A00',
    bodyParagraphs: [
      `Olá ${nome}, seu pagamento foi confirmado e sua conta da extensão de créditos infinitos da Lovable já está ativa.`,
      credencial,
      botao,
      '<strong>Importante:</strong> o primeiro dispositivo que entrar nesta conta fica vinculado a ela permanentemente. Faça o primeiro login no computador em que você vai usar a extensão.',
      'Guarde este e-mail: a senha não é exibida em nenhum outro lugar e não existe recuperação automática.',
    ],
  });

  const text = [
    `Sua conta está pronta! Olá ${nome}, seu pagamento foi confirmado.`,
    ``,
    `E-mail: ${args.email}`,
    `Senha: ${args.password}`,
    `Validade: ${validade}`,
    args.extensionUrl ? `Baixar a extensão: ${args.extensionUrl}` : '',
    ``,
    `IMPORTANTE: o primeiro dispositivo que entrar nesta conta fica vinculado a ela permanentemente.`,
    `Guarde este e-mail: a senha não é exibida em nenhum outro lugar.`,
  ].filter(Boolean).join('\n');

  return { subject: 'Sua conta dos Créditos Infinitos Lovable', html, text };
}
```

Confira a assinatura real de `contentShell` no início do arquivo e ajuste se os nomes das props diferirem — o objetivo é reaproveitar o shell existente, não criar um novo.

- [ ] **Step 4: Wrapper de envio**

Acrescentar a `src/lib/email/send.ts`, depois de `sendDeliveryEmail`:

```ts
export async function sendLovableCredentialEmail(
  to: string,
  args: Parameters<typeof lovableCredentialEmail>[0],
): Promise<void> {
  const { lovableCredentialEmail } = await import('./templates');
  await deliver(to, lovableCredentialEmail(args));
}
```

E acrescentar `lovableCredentialEmail` à lista de tipos importados na primeira linha do arquivo (é um `import type`, o import real acontece dentro da função).

- [ ] **Step 5: Rodar e ver passar (template)**

Run: `npx vitest run src/lib/email/templates.test.ts -t lovableCredentialEmail`
Esperado: PASS (4 casos).

- [ ] **Step 6: Escrever os testes do provisionamento**

Acrescentar a `src/services/lovable.test.ts`:

```ts
vi.mock('@/lib/email/send', () => ({ sendLovableCredentialEmail: vi.fn() }));
import { sendLovableCredentialEmail } from '@/lib/email/send';
import { provisionarVenda, reenviarProvisionamento } from './lovable';

/** Cria link + plano lovable + link_payment pago e devolve o id do link_payment. */
async function criarVendaPaga(vendedorId: string, email: string | null, dias: number | null) {
  const { criarLink } = await import('./payment-link');
  const { link, planos } = await criarLink(testDb, {
    userId: vendedorId, title: 'Lovable 30 dias', emailFieldMode: 'required',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 10_000, deliveryType: 'lovable_account', lovableAccessDays: dias }],
  });
  const [cob] = await testDb.insert(cobrancas).values({
    userId: vendedorId, valorBaseCents: 10_000, taxaCents: 2_000, liquidoCents: 8_000,
    custoGatewayCents: 0, descricao: 'Lovable', status: 'paid',
    expiresAt: new Date(Date.now() + 3_600_000), paymentLinkId: link.id,
  }).returning();
  const [lp] = await testDb.insert(linkPayments).values({
    paymentLinkId: link.id, cobrancaId: cob.id, planId: planos[0].id,
    payerName: 'Comprador', payerEmail: email, grossAmountCents: 10_000, status: 'paid',
  }).returning();
  return lp.id;
}

describe('services/lovable — provisionamento da venda', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('cria a conta, grava a posse no vendedor e manda o email com a senha', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ email: 'comprador@x.com', accessExpiresAt: new Date('2026-08-27') }));

    await provisionarVenda(testDb, { linkPaymentId: lpId });

    expect(client.adminCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'comprador@x.com', accessDays: 30 }),
    );
    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.userId).toBe(vendedor);          // dono = VENDEDOR, não o comprador
    expect(row.source).toBe('sale');
    expect(row.status).toBe('active');
    expect(row.linkPaymentId).toBe(lpId);

    const [to, args] = vi.mocked(sendLovableCredentialEmail).mock.calls[0];
    expect(to).toBe('comprador@x.com');
    expect(args.password.length).toBeGreaterThanOrEqual(12);
  });

  it('é idempotente: chamar duas vezes não cria segunda conta nem segundo email', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());

    await provisionarVenda(testDb, { linkPaymentId: lpId });
    await provisionarVenda(testDb, { linkPaymentId: lpId });

    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1);
    expect(client.adminCreateUser).toHaveBeenCalledTimes(1);
    expect(sendLovableCredentialEmail).toHaveBeenCalledTimes(1);
  });

  it('Lambda fora do ar grava failed sem lançar (o pagamento já foi creditado)', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));

    await expect(provisionarVenda(testDb, { linkPaymentId: lpId })).resolves.toBeUndefined();

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('failed');
    expect(row.lovableUserId).toBeNull();
    expect(row.failureReason).toContain('LOVABLE_UNAVAILABLE');
    expect(sendLovableCredentialEmail).not.toHaveBeenCalled();
  });

  it('sem email do pagador não provisiona e registra o motivo', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, null, 30);

    await provisionarVenda(testDb, { linkPaymentId: lpId });

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('failed');
    expect(row.failureReason).toContain('sem e-mail');
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('reenviarProvisionamento recupera uma linha failed', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValueOnce(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await provisionarVenda(testDb, { linkPaymentId: lpId });
    const [falha] = await testDb.select().from(lovableAccounts);

    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ email: 'comprador@x.com' }));
    const conta = await reenviarProvisionamento(testDb, { userId: vendedor, id: falha.id });

    expect(conta.status).toBe('active');
    expect(sendLovableCredentialEmail).toHaveBeenCalledTimes(1);
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1);
  });

  it('reenviar de conta de outro dono dá NotFoundError', async () => {
    const vendedor = await criarDono('a@x.com');
    const invasor = await criarDono('b@x.com');
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await provisionarVenda(testDb, { linkPaymentId: lpId });
    const [falha] = await testDb.select().from(lovableAccounts);

    await expect(reenviarProvisionamento(testDb, { userId: invasor, id: falha.id }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});
```

Acrescente `cobrancas` e `linkPayments` aos imports de `@/db/schema` no topo do arquivo de teste.

- [ ] **Step 7: Rodar e ver falhar**

Run: `npx vitest run src/services/lovable.test.ts -t provisionamento`
Esperado: FAIL — `provisionarVenda is not exported`.

- [ ] **Step 8: Implementar `provisionarVenda` e `reenviarProvisionamento`**

Acrescentar ao fim de `src/services/lovable.ts`:

```ts
import { linkPayments, paymentLinks, linkPlans } from '@/db/schema';

interface DadosVenda {
  sellerId: string;
  payerEmail: string | null;
  payerName: string | null;
  accessDays: number | null;
}

async function lerVenda(db: DB, linkPaymentId: string): Promise<DadosVenda | null> {
  const [row] = await db
    .select({
      sellerId: paymentLinks.userId,
      payerEmail: linkPayments.payerEmail,
      payerName: linkPayments.payerName,
      accessDays: linkPlans.lovableAccessDays,
    })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(linkPlans, eq(linkPayments.planId, linkPlans.id))
    .where(eq(linkPayments.id, linkPaymentId))
    .limit(1);
  return row ?? null;
}

/** Envia o email de credencial. Isolado para o reenvio reaproveitar. */
async function entregarCredencial(
  db: DB,
  args: { to: string; buyerName: string | null; password: string; accessExpiresAt: Date | null },
): Promise<void> {
  const { getLovableSettings } = await import('@/services/platform-settings');
  const { extensionUrl } = await getLovableSettings(db);
  const { sendLovableCredentialEmail } = await import('@/lib/email/send');
  await sendLovableCredentialEmail(args.to, {
    email: args.to,
    password: args.password,
    accessExpiresAt: args.accessExpiresAt,
    extensionUrl,
    buyerName: args.buyerName,
  });
}

/** Provisiona a conta comprada por um pagamento de link.
 *
 *  NUNCA lança: é chamada de dentro do handler de webhook, depois do crédito no saldo
 *  do vendedor. Falhar aqui não pode fazer o provedor reentregar o webhook nem desfazer
 *  o pagamento. Erro vira uma linha `status='failed'` que o vendedor reenvia pelo painel.
 *
 *  Idempotente por `unique(link_payment_id)`: webhook duplicado não cria segunda conta. */
export async function provisionarVenda(db: DB, args: { linkPaymentId: string }): Promise<void> {
  const existente = await db.select({ id: lovableAccounts.id }).from(lovableAccounts)
    .where(eq(lovableAccounts.linkPaymentId, args.linkPaymentId));
  if (existente.length > 0) return;

  const venda = await lerVenda(db, args.linkPaymentId);
  if (!venda) return;

  if (!venda.payerEmail) {
    await db.insert(lovableAccounts).values({
      userId: venda.sellerId, email: '(sem e-mail)', accessDays: venda.accessDays,
      source: 'sale', status: 'failed', failureReason: 'pagador sem e-mail no checkout',
      linkPaymentId: args.linkPaymentId,
    }).onConflictDoNothing();
    return;
  }

  const password = gerarSenha();
  try {
    const { adminCreateUser } = await import('@/lib/lovable/client');
    const remoto = await adminCreateUser({
      email: venda.payerEmail, name: venda.payerName, password, accessDays: venda.accessDays,
    });

    await db.insert(lovableAccounts).values({
      userId: venda.sellerId,
      lovableUserId: remoto.id,
      email: remoto.email,
      name: remoto.name,
      accessExpiresAt: remoto.accessExpiresAt,
      accessDays: venda.accessDays,
      source: 'sale',
      status: 'active',
      linkPaymentId: args.linkPaymentId,
    }).onConflictDoNothing();

    await entregarCredencial(db, {
      to: venda.payerEmail, buyerName: venda.payerName,
      password, accessExpiresAt: remoto.accessExpiresAt,
    });
  } catch (e) {
    const motivo = e instanceof DomainError ? `${e.code}: ${e.message}` : String(e);
    console.error('[lovable] provisionamento falhou', args.linkPaymentId, motivo);
    await db.insert(lovableAccounts).values({
      userId: venda.sellerId, email: venda.payerEmail, name: venda.payerName,
      accessDays: venda.accessDays, source: 'sale', status: 'failed',
      failureReason: motivo, linkPaymentId: args.linkPaymentId,
    }).onConflictDoNothing();
  }
}

/** Retenta uma venda que ficou `failed`. Gera senha NOVA — a anterior nunca chegou
 *  a existir na Lambda (o create falhou) nem foi enviada por email. */
export async function reenviarProvisionamento(
  db: DB,
  args: { userId: string; id: string },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (row.status !== 'failed') throw new DomainError('esta conta não está pendente', 'LOVABLE_NOT_FAILED');
  if (!row.email || row.email === '(sem e-mail)') {
    throw new DomainError('o pagador não deixou e-mail; entre em contato com ele', 'LOVABLE_NO_EMAIL');
  }

  const password = gerarSenha();
  const { adminCreateUser } = await import('@/lib/lovable/client');
  const remoto = await adminCreateUser({
    email: row.email, name: row.name, password, accessDays: row.accessDays,
  });

  const [updated] = await db.update(lovableAccounts).set({
    lovableUserId: remoto.id,
    accessExpiresAt: remoto.accessExpiresAt,
    status: 'active',
    failureReason: null,
    updatedAt: new Date(),
  }).where(eq(lovableAccounts.id, row.id)).returning();

  await entregarCredencial(db, {
    to: row.email, buyerName: row.name, password, accessExpiresAt: remoto.accessExpiresAt,
  });

  return toResumo(updated, remoto);
}
```

Ajuste o import do topo do arquivo para incluir `linkPayments, paymentLinks, linkPlans` na mesma linha de `lovableAccounts` (não deixe dois imports de `@/db/schema`).

- [ ] **Step 9: Ligar o ramo novo na entrega do link**

Em `src/services/payment-link.ts`, dentro de `sendDeliveryForLinkPayment`, trocar o `select` e o corpo por:

```ts
export async function sendDeliveryForLinkPayment(db: DB, where: SQL): Promise<void> {
  const row = await db
    .select({
      linkPaymentId: linkPayments.id,
      deliveryType: linkPlans.deliveryType,
      deliveryContent: linkPlans.deliveryContent,
      deliveryEmailSubject: linkPlans.deliveryEmailSubject,
      deliveryEmailBody: linkPlans.deliveryEmailBody,
      productName: paymentLinks.title,
      payerEmail: linkPayments.payerEmail,
      payerName: linkPayments.payerName,
    })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(linkPlans, eq(linkPayments.planId, linkPlans.id))
    .where(where)
    .limit(1)
    .then((r) => r[0] ?? null);

  if (!row) return;

  // Venda de acesso Lovable: provisiona a conta na Lambda e manda a credencial.
  // `provisionarVenda` nunca lança — o pagamento já foi creditado.
  if (row.deliveryType === 'lovable_account') {
    const { provisionarVenda } = await import('@/services/lovable');
    await provisionarVenda(db, { linkPaymentId: row.linkPaymentId });
    return;
  }

  if (row.deliveryType !== 'email_content' || !row.deliveryContent || !row.payerEmail) return;

  const { sendDeliveryEmail } = await import('@/lib/email/send');
  await sendDeliveryEmail(row.payerEmail, {
    productName: row.productName,
    buyerName: row.payerName,
    deliveryContent: row.deliveryContent,
    customSubject: row.deliveryEmailSubject,
    customBody: row.deliveryEmailBody,
  });
}
```

- [ ] **Step 10: Rodar e ver passar**

Run: `npx vitest run src/services/lovable.test.ts src/lib/email/templates.test.ts src/services/payment-link.test.ts`
Esperado: PASS em tudo.

- [ ] **Step 11: Commit**

```bash
git add src/services/lovable.ts src/services/lovable.test.ts src/services/payment-link.ts \
        src/lib/email/templates.ts src/lib/email/templates.test.ts src/lib/email/send.ts
git commit -m "feat(lovable): provisiona conta na venda e entrega credencial por email

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 8: Server functions

**Files:**
- Create: `src/lib/api/lovable.functions.ts`
- Modify: `src/lib/api/admin-platform.functions.ts` (leitura + escrita das configs Lovable)

**Interfaces:**
- Consumes: tudo de `src/services/lovable.ts` (Tasks 5 e 7), `getLovableSettings`/`setLovableSettings` (Task 3), `criarLink` (Task 6)
- Produces (usadas pela Task 9 e 10):
  - `listarContasLovableFn()` → `{ contas: ContaResumo[]; stale: boolean; extensionUrl: string; feeBps: number }`
  - `criarContaLovableFn({ email, name?, password?, accessDays })` → `{ conta, password }`
  - `estenderAcessoLovableFn({ id, accessDays })` → `ContaResumo`
  - `desvincularDispositivoLovableFn({ id })` → `ContaResumo`
  - `deletarContaLovableFn({ id })` → `{ ok: true }`
  - `reenviarProvisionamentoLovableFn({ id })` → `ContaResumo`
  - `criarLinkLovableFn({ title, amountCents, accessDays })` → `{ slug: string }`
  - `listarLinksLovableFn()` → `{ links: Array<{ id, slug, title, amountCents, accessDays, vendas, recebidoCents }> }`
  - `getPlatformSettingsFn` passa a devolver também `lovable: { feeBps, extensionUrl }`
  - `setLovableSettingsFn({ feeBps?, extensionUrl? })` → `{ ok: true }`

- [ ] **Step 1: Criar `src/lib/api/lovable.functions.ts`**

Não há teste unitário para server functions neste repositório (o padrão é testar o serviço). A verificação é feita na Task 11, pela UI.

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** `accessDays`: número de dias, ou null para acesso vitalício. */
const accessDaysSchema = z.number().int().min(1).max(36500).nullable();

export const listarContasLovableFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarContas } = await import('@/services/lovable');
    const { getLovableSettings } = await import('@/services/platform-settings');
    const db = getDb();
    const [{ contas, stale }, settings] = await Promise.all([
      listarContas(db, context.userId),
      getLovableSettings(db),
    ]);
    return { contas, stale, extensionUrl: settings.extensionUrl, feeBps: settings.feeBps };
  });

export const criarContaLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    email: z.string().email(),
    name: z.string().max(120).optional(),
    password: z.string().min(8).max(128).optional(),
    accessDays: accessDaysSchema,
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarConta } = await import('@/services/lovable');
    return criarConta(getDb(), { userId: context.userId, ...data });
  });

export const estenderAcessoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), accessDays: accessDaysSchema }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { estenderAcesso } = await import('@/services/lovable');
    return estenderAcesso(getDb(), { userId: context.userId, ...data });
  });

export const desvincularDispositivoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { desvincularDispositivo } = await import('@/services/lovable');
    return desvincularDispositivo(getDb(), { userId: context.userId, id: data.id });
  });

export const deletarContaLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deletarConta } = await import('@/services/lovable');
    await deletarConta(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

export const reenviarProvisionamentoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { reenviarProvisionamento } = await import('@/services/lovable');
    return reenviarProvisionamento(getDb(), { userId: context.userId, id: data.id });
  });

/** Cria o link de revenda. Força PIX-only e e-mail obrigatório: sem e-mail não há
 *  para onde entregar a credencial, e a taxa/entrega Lovable só existe no caminho PIX. */
export const criarLinkLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    title: z.string().min(1).max(120),
    amountCents: z.number().int().min(500),
    accessDays: accessDaysSchema,
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarLink } = await import('@/services/payment-link');
    const { link } = await criarLink(getDb(), {
      userId: context.userId,
      title: data.title,
      description: data.accessDays === null
        ? 'Acesso vitalício à extensão de créditos infinitos da Lovable'
        : `${data.accessDays} dias de acesso à extensão de créditos infinitos da Lovable`,
      emailFieldMode: 'required',
      nameFieldMode: 'required',
      acceptsBoleto: false,
      acceptsCard: false,
      primaryColor: '#FF6A00',
      accentColor: '#FF8A1F',
      planos: [{
        name: null,
        priceMode: 'fixed',
        amountCents: data.amountCents,
        deliveryType: 'lovable_account',
        lovableAccessDays: data.accessDays,
      }],
    });
    return { slug: link.slug };
  });

export const listarLinksLovableFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarLinksLovable } = await import('@/services/lovable');
    return { links: await listarLinksLovable(getDb(), context.userId) };
  });
```

- [ ] **Step 2: Implementar `listarLinksLovable` no serviço**

Acrescentar ao fim de `src/services/lovable.ts`:

```ts
export interface LinkLovableResumo {
  id: string;
  slug: string;
  title: string;
  amountCents: number;
  accessDays: number | null;
  vendas: number;
  recebidoCents: number;
}

/** Links de revenda do usuário: são os payment_links cujo plano entrega conta Lovable.
 *  `recebidoCents` soma o LÍQUIDO já creditado (bruto - taxa da plataforma). */
export async function listarLinksLovable(db: DB, userId: string): Promise<LinkLovableResumo[]> {
  const rows = await db
    .select({
      id: paymentLinks.id,
      slug: paymentLinks.slug,
      title: paymentLinks.title,
      amountCents: linkPlans.amountCents,
      accessDays: linkPlans.lovableAccessDays,
      vendas: sql<number>`count(${linkPayments.id}) filter (where ${linkPayments.status} = 'paid')`,
      recebidoCents: sql<number>`coalesce(sum(${cobrancas.liquidoCents}) filter (where ${linkPayments.status} = 'paid'), 0)`,
    })
    .from(paymentLinks)
    .innerJoin(linkPlans, eq(linkPlans.linkId, paymentLinks.id))
    .leftJoin(linkPayments, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(cobrancas, eq(linkPayments.cobrancaId, cobrancas.id))
    .where(and(eq(paymentLinks.userId, userId), eq(linkPlans.deliveryType, 'lovable_account')))
    .groupBy(paymentLinks.id, linkPlans.amountCents, linkPlans.lovableAccessDays)
    .orderBy(desc(paymentLinks.createdAt));

  return rows.map((r) => ({
    id: r.id, slug: r.slug, title: r.title,
    amountCents: r.amountCents ?? 0,
    accessDays: r.accessDays,
    vendas: Number(r.vendas),
    recebidoCents: Number(r.recebidoCents),
  }));
}
```

Acrescente `sql` ao import de `drizzle-orm` e `cobrancas` ao import de `@/db/schema` no topo do arquivo.

- [ ] **Step 3: Teste de `listarLinksLovable`**

Acrescentar a `src/services/lovable.test.ts`:

```ts
it('listarLinksLovable traz só os links de revenda do dono, com vendas e líquido', async () => {
  const vendedor = await criarDono('a@x.com');
  const outro = await criarDono('b@x.com');
  await criarVendaPaga(vendedor, 'comprador@x.com', 30);
  await criarVendaPaga(outro, 'comprador2@x.com', 30);

  const { criarLink } = await import('./payment-link');
  await criarLink(testDb, {
    userId: vendedor, title: 'Produto comum',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 5_000, deliveryType: 'none' }],
  });

  const links = await listarLinksLovable(testDb, vendedor);
  expect(links).toHaveLength(1);
  expect(links[0].accessDays).toBe(30);
  expect(links[0].vendas).toBe(0);      // linkPayments criado com status 'paid'? ver nota
});
```

Nota: `criarVendaPaga` insere `link_payments` com `status: 'paid'`, então `vendas` deve ser `1` e `recebidoCents` `8000`. Ajuste as duas asserções para `expect(links[0].vendas).toBe(1)` e `expect(links[0].recebidoCents).toBe(8_000)` — e se os números não baterem, o bug está na query, não no teste.

- [ ] **Step 4: Rodar**

Run: `npx vitest run src/services/lovable.test.ts`
Esperado: PASS.

- [ ] **Step 5: Expor as configs Lovable nas server fns de admin**

Em `src/lib/api/admin-platform.functions.ts`, dentro de `getPlatformSettingsFn`, acrescentar `getLovableSettings` ao import dinâmico de `@/services/platform-settings` e acrescentar ao objeto retornado:

```ts
    lovable: await getLovableSettings(db),
```

E acrescentar ao fim do arquivo:

```ts
export const setLovableSettingsFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    feeBps: z.number().int().min(0).max(10000).optional(),
    extensionUrl: z.string().max(500).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setLovableSettings } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setLovableSettings(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.lovable_settings',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
```

- [ ] **Step 6: Verificar tipos**

Run: `npx tsc --noEmit`
Esperado: sem erros novos. Compare com o resultado do mesmo comando em `git stash` se houver erros pré-existentes.

- [ ] **Step 7: Commit**

```bash
git add src/lib/api/lovable.functions.ts src/lib/api/admin-platform.functions.ts src/services/lovable.ts src/services/lovable.test.ts
git commit -m "feat(lovable): server functions de contas, links de revenda e configs

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 9: Página `/app/lovable`

**Files:**
- Create: `src/routes/app.lovable.tsx`
- Modify: `src/painel/components/PainelShell.tsx:58-65` (grupo "Ferramentas") e `:78-105` (`PAGE_TITLES`)
- Modify: `src/routeTree.gen.ts` (gerado automaticamente — **não editar à mão**)

**Interfaces:**
- Consumes: todas as server fns da Task 8.
- Produces: rota `/app/lovable`.

**Contexto de UI:** siga `src/routes/app.selo.tsx` como referência de estrutura (`createFileRoute`, `PageHeader`, `GlassCard`, `SectionLabel`, `Button`, `toast` do sonner). Cores: laranja `#FF6A00` / `#FF8A1F` sobre fundo escuro. Valores monetários sempre em centavos internamente, formatados com `toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })` na exibição.

- [ ] **Step 1: Criar a rota com banner e o esqueleto das duas seções**

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Zap, Copy, Trash2, CalendarPlus, Unlink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { GlassCard } from '@/components/ui-pro/glass/GlassCard';
import { SectionLabel } from '@/components/ui-pro/glass/SectionLabel';
import { Button } from '@/components/ui/button';
import {
  listarContasLovableFn, criarContaLovableFn, estenderAcessoLovableFn,
  desvincularDispositivoLovableFn, deletarContaLovableFn, reenviarProvisionamentoLovableFn,
  criarLinkLovableFn, listarLinksLovableFn,
} from '@/lib/api/lovable.functions';

export const Route = createFileRoute('/app/lovable')({
  head: () => ({ meta: [{ title: 'Créditos Infinitos Lovable — LaranjaPay' }] }),
  component: LovablePage,
});

/** Opções de validade. null = vitalício; -1 = "personalizado" (abre input de dias). */
const VALIDADES: { label: string; value: number | null }[] = [
  { label: 'Vitalício', value: null },
  { label: '7 dias', value: 7 },
  { label: '30 dias', value: 30 },
  { label: '90 dias', value: 90 },
  { label: '365 dias', value: 365 },
];

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarValidade(iso: string | Date | null): string {
  if (!iso) return 'Vitalício';
  return new Date(iso).toLocaleDateString('pt-BR');
}

function LovablePage() {
  const qc = useQueryClient();
  const contasQ = useQuery({ queryKey: ['lovable', 'contas'], queryFn: () => listarContasLovableFn() });
  const linksQ = useQuery({ queryKey: ['lovable', 'links'], queryFn: () => listarLinksLovableFn() });

  const extensionUrl = contasQ.data?.extensionUrl ?? '';
  const feeBps = contasQ.data?.feeBps ?? 2000;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        className="rounded-3xl p-8 md:p-10 relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #FF6A00 0%, #FF8A1F 100%)' }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-2 text-[#050505]/70 text-xs font-semibold tracking-[0.2em] uppercase">
            <Zap className="h-4 w-4" /> Extensão
          </div>
          <h1 className="mt-3 text-3xl md:text-4xl font-extrabold text-[#050505]">
            Créditos Infinitos Lovable
          </h1>
          <p className="mt-2 text-[#050505]/80 text-base md:text-lg">
            Crie uma conta na extensão de créditos infinitos para a Lovable
          </p>
          <div className="mt-6">
            <Button
              disabled={!extensionUrl}
              onClick={() => window.open(extensionUrl, '_blank', 'noopener')}
              className="bg-[#050505] text-white hover:bg-[#1a1a1a]"
            >
              <Download className="h-4 w-4 mr-2" />
              Baixar Extensão
            </Button>
            {!extensionUrl && (
              <p className="mt-2 text-xs text-[#050505]/70">
                O link de download ainda não foi configurado pelo administrador.
              </p>
            )}
          </div>
        </div>
      </div>

      <ContasSection query={contasQ} qc={qc} />
      <LinksSection query={linksQ} qc={qc} feeBps={feeBps} />
    </div>
  );
}
```

- [ ] **Step 2: Implementar a seção de contas**

Acrescentar ao mesmo arquivo:

```tsx
function ContasSection({ query, qc }: { query: ReturnType<typeof useQuery>; qc: ReturnType<typeof useQueryClient> }) {
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const [validade, setValidade] = useState<number | null>(30);
  const [diasCustom, setDiasCustom] = useState('');
  const [custom, setCustom] = useState(false);
  const [senhaGerada, setSenhaGerada] = useState<{ email: string; password: string } | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['lovable'] });

  const criar = useMutation({
    mutationFn: (v: { email: string; name?: string; accessDays: number | null }) =>
      criarContaLovableFn({ data: v }),
    onSuccess: (res) => {
      setSenhaGerada({ email: res.conta.email, password: res.password });
      setEmail(''); setNome('');
      invalidate();
      toast.success('Conta criada');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const estender = useMutation({
    mutationFn: (v: { id: string; accessDays: number | null }) => estenderAcessoLovableFn({ data: v }),
    onSuccess: () => { invalidate(); toast.success('Validade atualizada'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const desvincular = useMutation({
    mutationFn: (id: string) => desvincularDispositivoLovableFn({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success('Dispositivo desvinculado'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletar = useMutation({
    mutationFn: (id: string) => deletarContaLovableFn({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success('Conta deletada'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const reenviar = useMutation({
    mutationFn: (id: string) => reenviarProvisionamentoLovableFn({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success('Conta provisionada e e-mail enviado'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const diasEscolhidos = custom ? (Number(diasCustom) || 0) : validade;

  return (
    <GlassCard className="p-6">
      <SectionLabel>Minhas contas</SectionLabel>

      <div className="grid gap-3 md:grid-cols-4 mt-4">
        <input className="input" placeholder="E-mail da conta" value={email}
               onChange={(e) => setEmail(e.target.value)} />
        <input className="input" placeholder="Nome (opcional)" value={nome}
               onChange={(e) => setNome(e.target.value)} />
        <select
          className="input"
          value={custom ? 'custom' : String(validade)}
          onChange={(e) => {
            if (e.target.value === 'custom') { setCustom(true); return; }
            setCustom(false);
            setValidade(e.target.value === 'null' ? null : Number(e.target.value));
          }}
        >
          {VALIDADES.map((v) => (
            <option key={String(v.value)} value={String(v.value)}>{v.label}</option>
          ))}
          <option value="custom">Personalizado…</option>
        </select>
        {custom && (
          <input className="input" type="number" min={1} max={36500} placeholder="Dias"
                 value={diasCustom} onChange={(e) => setDiasCustom(e.target.value)} />
        )}
        <Button
          disabled={criar.isPending || !email}
          onClick={() => criar.mutate({
            email,
            name: nome || undefined,
            accessDays: custom ? (diasEscolhidos || null) : validade,
          })}
        >
          Criar conta
        </Button>
      </div>

      {senhaGerada && (
        <div className="mt-4 rounded-xl border border-[#FF6A00]/40 bg-[#FF6A00]/10 p-4">
          <p className="text-sm text-white/80">
            Guarde a senha agora — ela não será exibida de novo e não existe recuperação.
          </p>
          <div className="mt-2 flex items-center gap-3 font-mono text-[#FF8A1F]">
            <span>{senhaGerada.email}</span>
            <span>·</span>
            <span>{senhaGerada.password}</span>
            <Button size="sm" variant="ghost" onClick={() => {
              navigator.clipboard.writeText(`${senhaGerada.email} / ${senhaGerada.password}`);
              toast.success('Credencial copiada');
            }}><Copy className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {query.data?.stale && (
        <p className="mt-4 text-xs text-amber-400">
          Não foi possível confirmar a validade das contas agora — os dados abaixo podem estar desatualizados.
        </p>
      )}

      <div className="mt-6 space-y-2">
        {(query.data?.contas ?? []).map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white/5 p-4">
            <div className="min-w-[200px] flex-1">
              <div className="font-medium text-white">{c.email}</div>
              <div className="text-xs text-white/60">
                {formatarValidade(c.accessExpiresAt)} ·{' '}
                {c.source === 'sale' ? 'Venda' : 'Manual'} ·{' '}
                {c.deviceBound ? 'Dispositivo vinculado' : 'Sem dispositivo'}
              </div>
              {c.status === 'failed' && (
                <div className="text-xs text-red-400 mt-1">Falhou: {c.failureReason}</div>
              )}
            </div>

            {c.status === 'failed' ? (
              <Button size="sm" disabled={reenviar.isPending} onClick={() => reenviar.mutate(c.id)}>
                <RefreshCw className="h-4 w-4 mr-1" /> Reenviar
              </Button>
            ) : (
              <>
                <Button size="sm" variant="outline"
                        onClick={() => estender.mutate({ id: c.id, accessDays: 30 })}>
                  <CalendarPlus className="h-4 w-4 mr-1" /> +30 dias
                </Button>
                <Button size="sm" variant="outline"
                        onClick={() => estender.mutate({ id: c.id, accessDays: null })}>
                  Vitalícia
                </Button>
                <Button size="sm" variant="outline" disabled={!c.deviceBound}
                        onClick={() => desvincular.mutate(c.id)}>
                  <Unlink className="h-4 w-4 mr-1" /> Desvincular
                </Button>
              </>
            )}
            <Button size="sm" variant="destructive" onClick={() => {
              const digitado = window.prompt(`Digite ${c.email} para confirmar a exclusão:`);
              if (digitado === c.email) deletar.mutate(c.id);
            }}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {query.data && query.data.contas.length === 0 && (
          <p className="text-sm text-white/50">Nenhuma conta ainda.</p>
        )}
      </div>
    </GlassCard>
  );
}
```

Substitua `className="input"` pela classe de input que o repositório já usa (procure em `src/routes/app.produtos.index.tsx` ou `app.links.novo`) — não invente um estilo novo.

- [ ] **Step 3: Implementar a seção de links de revenda**

```tsx
function LinksSection({ query, qc, feeBps }: {
  query: ReturnType<typeof useQuery>; qc: ReturnType<typeof useQueryClient>; feeBps: number;
}) {
  const [titulo, setTitulo] = useState('Créditos Infinitos Lovable');
  const [valor, setValor] = useState('');
  const [dias, setDias] = useState<number | null>(30);

  const valorCents = Math.round((Number(valor.replace(',', '.')) || 0) * 100);
  const taxaCents = Math.ceil((valorCents * feeBps) / 10000);
  const recebeCents = Math.max(valorCents - taxaCents, 0);

  const criar = useMutation({
    mutationFn: () => criarLinkLovableFn({ data: { title: titulo, amountCents: valorCents, accessDays: dias } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['lovable', 'links'] });
      navigator.clipboard.writeText(`${window.location.origin}/l/${res.slug}`);
      toast.success('Link criado e copiado');
      setValor('');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <GlassCard className="p-6">
      <SectionLabel>Links de revenda</SectionLabel>
      <p className="mt-2 text-sm text-white/60">
        Quem pagar pelo seu link recebe a credencial de acesso por e-mail automaticamente.
      </p>

      <div className="grid gap-3 md:grid-cols-4 mt-4">
        <input className="input" placeholder="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        <input className="input" placeholder="Valor (R$)" inputMode="decimal" value={valor}
               onChange={(e) => setValor(e.target.value)} />
        <select className="input" value={String(dias)}
                onChange={(e) => setDias(e.target.value === 'null' ? null : Number(e.target.value))}>
          {VALIDADES.map((v) => <option key={String(v.value)} value={String(v.value)}>{v.label}</option>)}
        </select>
        <Button disabled={criar.isPending || valorCents < 500} onClick={() => criar.mutate()}>
          Gerar link
        </Button>
      </div>

      {valorCents >= 500 && (
        <p className="mt-3 text-sm text-white/70">
          Comprador paga <strong className="text-white">{brl(valorCents)}</strong> · você recebe{' '}
          <strong className="text-[#FF8A1F]">{brl(recebeCents)}</strong>{' '}
          (taxa {(feeBps / 100).toFixed(0)}%)
        </p>
      )}

      <div className="mt-6 space-y-2">
        {(query.data?.links ?? []).map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white/5 p-4">
            <div className="min-w-[200px] flex-1">
              <div className="font-medium text-white">{l.title}</div>
              <div className="text-xs text-white/60">
                {brl(l.amountCents)} · {l.accessDays === null ? 'Vitalício' : `${l.accessDays} dias`} ·{' '}
                {l.vendas} venda(s) · recebido {brl(l.recebidoCents)}
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => {
              navigator.clipboard.writeText(`${window.location.origin}/l/${l.slug}`);
              toast.success('Link copiado');
            }}>
              <Copy className="h-4 w-4 mr-1" /> Copiar link
            </Button>
          </div>
        ))}
        {query.data && query.data.links.length === 0 && (
          <p className="text-sm text-white/50">Nenhum link de revenda ainda.</p>
        )}
      </div>
    </GlassCard>
  );
}
```

**Confira o formato real da URL pública de um link** em `src/routes/app.links.index.tsx` (pode ser `/l/:slug`, `/:slug` ou subdomínio, conforme a spec de subdomínio de 2026-07-18) e use o mesmo aqui, nos dois lugares onde a URL é montada.

- [ ] **Step 4: Adicionar ao menu**

Em `src/painel/components/PainelShell.tsx`, no grupo `Ferramentas`, acrescentar como **primeiro** item:

```ts
      { label: 'Créditos Lovable', icon: Zap, to: '/app/lovable' },
```

Importar `Zap` do `lucide-react` na lista de ícones do topo do arquivo. E acrescentar em `PAGE_TITLES`:

```ts
  '/app/lovable': 'Créditos Infinitos Lovable',
```

- [ ] **Step 5: Subir o dev server e checar a rota**

```bash
npm run dev
```
Abrir `http://localhost:3000/app/lovable` logado. Esperado: banner laranja com o título, botão "Baixar Extensão" desabilitado (ainda não há URL configurada), as duas seções vazias, nenhum erro no console.

`src/routeTree.gen.ts` é regenerado pelo dev server ao detectar o arquivo novo. Não edite à mão; confirme que a rota aparece lá antes de commitar.

- [ ] **Step 6: Verificar tipos e lint**

Run: `npx tsc --noEmit`
Esperado: sem erros novos.

- [ ] **Step 7: Commit**

```bash
git add src/routes/app.lovable.tsx src/painel/components/PainelShell.tsx src/routeTree.gen.ts
git commit -m "feat(lovable): página /app/lovable com contas e links de revenda

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 10: Configuração no painel admin

**Files:**
- Modify: `src/routes/admin.configuracoes.tsx`

**Interfaces:**
- Consumes: `getPlatformSettingsFn` (campo `lovable`) e `setLovableSettingsFn` (Task 8)
- Produces: card "Créditos Infinitos Lovable" na tela de configurações.

- [ ] **Step 1: Ler o padrão do card de manutenção**

Abra `src/routes/admin.configuracoes.tsx` e localize o card do modo manutenção (fica no topo do arquivo, foi adicionado em 2026-07-23). Copie a estrutura dele: `GlassCard`, título, descrição, controle, `useMutation` com invalidação da query de settings e `toast`.

- [ ] **Step 2: Acrescentar o card Lovable**

Logo depois do card de manutenção:

```tsx
function LovableConfigCard({ settings, onSaved }: {
  settings: { feeBps: number; extensionUrl: string };
  onSaved: () => void;
}) {
  const [feePercent, setFeePercent] = useState(String(settings.feeBps / 100));
  const [url, setUrl] = useState(settings.extensionUrl);

  const salvar = useMutation({
    mutationFn: () => setLovableSettingsFn({
      data: { feeBps: Math.round(Number(feePercent.replace(',', '.')) * 100), extensionUrl: url },
    }),
    onSuccess: () => { onSaved(); toast.success('Configurações Lovable salvas'); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <GlassCard className="p-6">
      <SectionLabel>Créditos Infinitos Lovable</SectionLabel>
      <p className="mt-2 text-sm text-white/60">
        Percentual retido pela plataforma em cada venda de acesso por link, e o link de
        download da extensão usado no painel e no e-mail de entrega.
      </p>
      <div className="grid gap-3 md:grid-cols-3 mt-4">
        <label className="text-sm text-white/70">
          Taxa da plataforma (%)
          <input className="input mt-1" inputMode="decimal" value={feePercent}
                 onChange={(e) => setFeePercent(e.target.value)} />
        </label>
        <label className="text-sm text-white/70 md:col-span-2">
          URL de download da extensão (https://)
          <input className="input mt-1" placeholder="https://…" value={url}
                 onChange={(e) => setUrl(e.target.value)} />
        </label>
      </div>
      <Button className="mt-4" disabled={salvar.isPending} onClick={() => salvar.mutate()}>
        Salvar
      </Button>
    </GlassCard>
  );
}
```

E renderize-o no componente principal da rota, passando `settings={data.lovable}` e `onSaved={() => qc.invalidateQueries(...)}` seguindo exatamente como os outros cards recebem os dados e invalidam. Importe `setLovableSettingsFn` de `@/lib/api/admin-platform.functions`.

- [ ] **Step 3: Verificar na tela**

Com `npm run dev` rodando e logado como admin, abrir `/admin/configuracoes`. Preencher a taxa `20` e uma URL `https://exemplo.com/ext.zip`, salvar, recarregar: os valores devem persistir. Depois abrir `/app/lovable` e confirmar que o botão "Baixar Extensão" ficou habilitado.

Testar a validação: salvar com URL `http://x` deve mostrar o erro "URL da extensão precisa começar com https://".

- [ ] **Step 4: Commit**

```bash
git add src/routes/admin.configuracoes.tsx
git commit -m "feat(lovable): card de configuração no painel admin

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 11: Verificação fim-a-fim e migration em produção

**Files:** nenhum arquivo novo. Esta task é execução e verificação.

**Interfaces:**
- Consumes: tudo.
- Produces: sistema verificado em produção.

- [ ] **Step 1: Suíte completa local**

```bash
npx vitest run 2>&1 | tail -30
```
Esperado: os testes novos passam. Falhas pré-existentes por falta de `DATABASE_URL` continuam falhando — compare com o baseline (`git stash && npx vitest run 2>&1 | tail -30 && git stash pop`) antes de acusar regressão.

- [ ] **Step 2: Teste manual da venda em ambiente local**

Com `npm run dev`:
1. Em `/app/lovable`, gere um link de R$ 10,00 por 7 dias.
2. Abra o link em aba anônima, preencha nome e e-mail (um e-mail real seu) e gere o PIX.
3. Simule o pagamento pelo caminho que o repositório já usa para testar webhook (veja `src/lib/payments/*/webhook-handler.ts` e os testes correspondentes para o formato do payload).
4. Confirme: a conta aparece em `/app/lovable` com `source = Venda`; o e-mail chegou com credencial e link da extensão; o extrato do vendedor mostra o líquido de R$ 8,00.
5. Faça login na conta criada em `https://dcdray96l8edm.cloudfront.net` **de uma máquina/perfil descartável** — nunca da sua máquina principal, o vínculo é permanente.

Se o passo 3 for inviável localmente, marque-o como pendente e valide depois do deploy com uma venda real de R$ 5,00 (valor mínimo do PIX).

- [ ] **Step 3: Confirmar branch e diretório antes do deploy**

```bash
git branch --show-current && pwd
```
Esperado: a branch de trabalho e `/Users/r.montoya/projetos/ultrapay`. Confirme com o usuário antes de seguir — deploy é ação de produção.

- [ ] **Step 4: Deploy**

```bash
npx vercel deploy --prod --yes
```
Lembre: o deploy sobe a **árvore de trabalho inteira**, não o commit. Arquivos não commitados vão para produção.

- [ ] **Step 5: Rodar a migration no RDS de produção**

O deploy da Vercel não roda migrations, e sem elas toda query quebra com 500. Peça a `DATABASE_URL` de produção ao usuário (é var Sensitive, `vercel env pull` devolve vazio) e rode:

```bash
node --input-type=module -e "
import postgres from 'postgres';
import { readFileSync } from 'node:fs';
const sql = postgres(process.env.PROD_DATABASE_URL, { ssl: 'require', max: 1 });
await sql.unsafe(readFileSync('migrations/0093_lovable_accounts.sql', 'utf8'));
console.log('ok');
await sql.end();
"
```

Confirme:

```bash
node --input-type=module -e "
import postgres from 'postgres';
const sql = postgres(process.env.PROD_DATABASE_URL, { ssl: 'require', max: 1 });
console.log(await sql\`SELECT count(*) FROM lovable_accounts\`);
console.log(await sql\`SELECT lovable_fee_bps, lovable_extension_url FROM platform_settings WHERE id='global'\`);
await sql.end();
"
```
Esperado: contagem `0` e os defaults (a segunda query volta vazia se a linha `global` ainda não existir — normal).

- [ ] **Step 6: Configurar a URL da extensão em produção**

Em `https://www.laranja.site/admin/configuracoes`, preencher a URL de download da extensão e conferir a taxa (20%). Depois abrir `/app/lovable` e confirmar que o botão "Baixar Extensão" está habilitado.

- [ ] **Step 7: Venda real de validação**

Gere um link de R$ 5,00 por 7 dias, pague com PIX real de outra conta, e confirme os quatro pontos: conta criada, e-mail entregue, líquido de R$ 4,00 creditado, e login funcionando na conta nova (de máquina descartável). Depois delete a conta pelo painel para não deixar lixo.

- [ ] **Step 8: Registrar a feature no CLAUDE.md**

Acrescentar uma seção em `/Users/r.montoya/projetos/ultrapay/CLAUDE.md`, no mesmo formato da seção "Feature: Modo manutenção global":

```markdown
## Feature: Créditos Infinitos Lovable (2026-07-28)

- Página `/app/lovable` (qualquer logado): cria/gerencia contas da extensão Lovable e
  gera links de revenda.
- Backend externo: Lambda `lovable-auth` (us-east-1, RDS privado). Rotas admin novas
  (`/api/admin/users` POST/GET/PATCH/DELETE) protegidas por header `x-admin-secret`.
  Deploy dela é separado: `~/Downloads/lovable-auth/deploy.sh`.
- Env na Vercel: `LOVABLE_API_BASE`, `LOVABLE_ADMIN_SECRET` (Sensitive).
- Posse das contas em `lovable_accounts` (migration `0093`). A Lambda NÃO autoriza nada.
- Conta vendida nasce SEM device: o primeiro login do comprador vincula o dispositivo
  dele, para sempre. Nunca criar conta com device_id sintético para um comprador.
- Taxa da venda: `platform_settings.lovable_fee_bps` (default 2000 = 20%), aplicada em
  `criarCheckoutCobranca` no lugar da taxa do usuário quando o plano é `lovable_account`.
- Links Lovable são PIX-only, com e-mail obrigatório no checkout.
```

- [ ] **Step 9: Commit final**

```bash
git add CLAUDE.md
git commit -m "docs: registra a feature Créditos Infinitos Lovable no CLAUDE.md

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Self-review (executado ao escrever este plano)

**Cobertura da spec:** Camada 1 (Lambda) → Task 1. Camada 2 (dados) → Tasks 2 e 3. Camada 3 (client/serviço) → Tasks 4 e 5. Camada 4 (venda: taxa + entrega + e-mail) → Tasks 6 e 7. Camada 5 (página) → Task 9, com as server fns na Task 8 e o admin na Task 10. Tabela de erros da spec: `LOVABLE_EMAIL_TAKEN` (Task 4/5), Lambda fora na criação (Task 5), Lambda fora na venda → `failed` + reenvio (Task 7), listagem `stale` (Task 5), senha perdida → texto na UI e no e-mail (Tasks 7 e 9). Segurança da spec → Global Constraints + Tasks 1, 4 e 8. Fora de escopo da spec (cartão/boleto, reset de senha, rate limit, cota) permanece fora.

**Consistência de tipos:** `ContaResumo` é produzido em Task 5 e consumido nas Tasks 7, 8 e 9 com os mesmos campos. `LovableUser` (camelCase) só existe do client para dentro; a Lambda fala snake_case e a conversão está isolada em `mapUser`. `accessDays: number | null` significa a mesma coisa nas cinco camadas (null = vitalício). `feeBps` é sempre basis points; a UI divide por 100 apenas para exibir.

**Divergência com a spec, resolvida aqui:** a spec dizia `lovable_fee_percent` numeric; o plano usa `lovable_fee_bps` integer para casar com `FeeSchedule.percentBps`, que é o tipo que o motor de taxas do repositório já usa. Mesma semântica, sem conversão de ponto flutuante no cálculo de dinheiro.
