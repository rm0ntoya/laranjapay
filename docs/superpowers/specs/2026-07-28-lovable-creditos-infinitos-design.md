# Créditos Infinitos Lovable — revenda de contas pelo painel LaranjaPay

Data: 2026-07-28
Status: aprovado, pronto para plano de implementação

## Problema

O sistema `lovable-auth` (Lambda + RDS privado na AWS, descrito em
`~/Downloads/lovable-auth/SISTEMA.md`) autentica a extensão de créditos infinitos da Lovable.
Hoje ele só sabe cadastrar e logar: não há rota para listar, deletar, estender validade nem
desvincular dispositivo — tudo isso exige SQL manual num banco privado, atrás de bastion.

Queremos que qualquer usuário logado do LaranjaPay possa:

1. Criar e gerenciar suas próprias contas Lovable pelo painel.
2. Gerar links de pagamento que provisionam a conta automaticamente para quem pagar,
   entregando a credencial por email, com o vendedor recebendo o valor menos a taxa da
   plataforma (20%, configurável).

## Restrições que moldam o desenho

- **O vínculo de dispositivo é permanente e irreversível pelo usuário.** Criar a conta do
  comprador com um `device_id` sintético queimaria o vínculo e o comprador nunca conseguiria
  entrar (`DEVICE_MISMATCH`). Por isso a conta provisionada nasce **órfã** (sem linha em
  `devices`) — a seção 4 do SISTEMA.md garante que o primeiro login vincula o dispositivo de
  quem logar.
- **O RDS do lovable-auth é privado** (`PubliclyAccessible=false`, sem NAT). A Vercel não
  alcança o banco. Todo acesso passa obrigatoriamente pela Lambda.
- **A Lambda não tem noção de "dono"**. A posse das contas mora no Postgres do LaranjaPay.
- **`access_days` só é aceito no cadastro** hoje. Estender validade vira rota admin nova.
- Segredos de produção do lovable-auth estão em texto claro no SISTEMA.md. Nada disso é
  copiado para este repositório; o novo `ADMIN_SECRET` vive só em variável de ambiente.

## Arquitetura

```
/app/lovable (browser, sessão LaranjaPay)
   │  server functions (TanStack Start)
   ▼
LaranjaPay (Vercel)  ── lovable_accounts (posse)  ── Postgres RDS LaranjaPay
   │  fetch + header x-admin-secret
   ▼
API Gateway ─→ Lambda lovable-auth ─→ RDS lovableauth (privado)
```

Fluxo da venda:

```
comprador paga PIX → webhook do provedor → cobrança marcada paga
   → creditCashIn(vendedor, taxa = 20%)
   → sendDeliveryForLinkPayment: delivery_type = 'lovable_account'
        → gera senha aleatória
        → POST /api/admin/users na Lambda (conta órfã, access_days do plano)
        → INSERT lovable_accounts (dono = vendedor, source = 'sale')
        → email ao comprador: credencial + link da extensão + aviso do vínculo
```

## Camada 1 — Lambda `lovable-auth`: rotas admin

Arquivo: `~/Downloads/lovable-auth/lambda/index.mjs` (router manual sobre `event.rawPath`).

Autenticação: header `x-admin-secret`, comparado com `process.env.ADMIN_SECRET` via
`timingSafeEqual` sobre os SHA-256 dos dois valores (evita vazar tamanho e comparar em tempo
variável). Ausente ou divergente → `401 {"error":"não autorizado"}`. Se `ADMIN_SECRET` não
estiver definido no ambiente, as rotas respondem `503` — nunca "aberto por omissão".

| Método e rota | Corpo / query | Comportamento |
|---|---|---|
| `POST /api/admin/users` | `{email, name?, password, access_days?}` | Valida email (mesma regex do register) e senha (≥8). `409` se email existe. Cria `users` com `access_expires_at = now() + N dias` ou `NULL` (vitalício). **Não** cria linha em `devices` e **não** abre sessão. `201 {id, email, name, access_expires_at, created_at}`. Registra em `login_attempts` com `reason='admin_create'`. |
| `GET /api/admin/users?ids=<uuid,uuid>` | até 200 ids | `200 {users:[{id, email, name, is_active, access_expires_at, device_id, bound_at, last_seen_at}]}`. Ids desconhecidos são omitidos (não é erro). |
| `PATCH /api/admin/users/:id` | um de: `{access_days:N}`, `{lifetime:true}`, `{is_active:bool}`, `{unbind_device:true}` | `access_days` → `access_expires_at = now() + N dias`. `lifetime` → `NULL`. `unbind_device` → `DELETE FROM devices WHERE user_id = $1`. `404` se não existe. `200` com o usuário atualizado. |
| `DELETE /api/admin/users/:id` | — | `DELETE FROM users WHERE id=$1`; o `ON DELETE CASCADE` limpa `devices` e `sessions`. `200 {ok:true}` (idempotente: apagar o que já não existe também responde 200). |

`register`, `login`, `me` e `logout` ficam **intocados**. As regras de device e de validade de
acesso não mudam. `login_attempts` ganha os valores de `reason`: `admin_create`,
`admin_unbind`, `admin_delete`.

`deploy.sh` passa a incluir `ADMIN_SECRET=$ADMIN_SECRET` no `--environment` da Lambda, e
`.env.local` ganha a variável (chmod 600, não versionado).

### Testes da Lambda

Não há suíte automatizada no projeto lovable-auth. A verificação é por `curl` contra o endpoint
depois do deploy, com um roteiro fixo (criar → listar → estender → desvincular → deletar),
usando emails `teste-admin-*@exemplo.com` que são apagados ao final. Nunca usar o formulário do
browser numa máquina real (armadilha da seção 10 do SISTEMA.md).

## Camada 2 — Dados no LaranjaPay

### Tabela nova: `lovable_accounts`

```ts
// src/db/schema/lovable-accounts.ts
export const lovableAccountSource = pgEnum('lovable_account_source', ['manual', 'sale']);
export const lovableAccountStatus = pgEnum('lovable_account_status', ['active', 'failed', 'deleted']);

export const lovableAccounts = pgTable('lovable_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),   // dono no LaranjaPay
  lovableUserId: uuid('lovable_user_id'),                          // null enquanto status='failed'
  email: text('email').notNull(),
  name: text('name'),
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }), // null = vitalício
  accessDays: integer('access_days'),                              // o que foi vendido/pedido
  source: lovableAccountSource('source').notNull().default('manual'),
  status: lovableAccountStatus('status').notNull().default('active'),
  failureReason: text('failure_reason'),
  linkPaymentId: uuid('link_payment_id').references(() => linkPayments.id),
  createdAt, updatedAt,
}, (t) => ({
  byUser: index('lovable_accounts_user_idx').on(t.userId, t.createdAt),
  uniqPayment: unique('lovable_accounts_link_payment_unique').on(t.linkPaymentId),
}));
```

O `unique` em `linkPaymentId` é a idempotência do provisionamento: webhook reentregue não
cria duas contas para o mesmo pagamento.

A posse mora exclusivamente aqui. Toda server function filtra por `userId` da sessão antes de
falar com a Lambda — a Lambda aceita qualquer id válido, então a autorização é responsabilidade
do LaranjaPay.

### `platform_settings`

Duas colunas novas (mesmo padrão do `maintenance_mode`, com `?? default` quando não há linha):

- `lovable_fee_bps` — integer, default `2000`. Percentual retido pela plataforma na venda, em
  basis points (2000 = 20%), para casar com `FeeSchedule.percentBps` do motor de taxas.
- `lovable_extension_url` — text, default `''`. URL do download da extensão.

Editáveis em `/admin/configuracoes`, server fn admin com `adminMiddleware` + `adminAudit`.

### `link_plans`

- `delivery_type` ganha o valor `'lovable_account'` (alter do enum `plan_delivery_type`).
- Coluna nova `lovable_access_days` (integer, nullable — `NULL` = vitalício).

### Migrations

Arquivos novos em `migrations/`, com entrada correspondente em `migrations/meta/_journal.json`.
Como o deploy da Vercel não roda migrations, elas são aplicadas à mão no RDS de produção depois
do deploy (postgres-js, `ssl:'require'`), conforme o CLAUDE.md do projeto.

## Camada 3 — Serviço `lovable.ts` e client da Lambda

`src/lib/lovable/client.ts` — wrapper fino de `fetch` sobre a API admin. Lê
`LOVABLE_API_BASE` e `LOVABLE_ADMIN_SECRET` do ambiente. Server-only: o segredo nunca é
enviado ao browser. Erros HTTP viram `DomainError` com código (`LOVABLE_EMAIL_TAKEN`,
`LOVABLE_UNAVAILABLE`, …). Timeout de 15 s.

`src/services/lovable.ts` — regras de negócio, uma função por caso de uso:

| Função | O que faz |
|---|---|
| `criarConta(db, {userId, email, name, password?, accessDays})` | gera senha com `randomBytes` se não vier; chama a Lambda; grava `lovable_accounts` (source `manual`); devolve a senha **uma única vez** (não é persistida). |
| `listarContas(db, userId)` | lê as linhas do dono e enriquece com `GET /api/admin/users?ids=` (validade real, device vinculado, `last_seen_at`). Se a Lambda estiver fora, devolve o que há no banco local com um flag `stale`. |
| `estenderAcesso(db, {userId, id, accessDays\|lifetime})` | checa posse, `PATCH`, atualiza `accessExpiresAt` local. |
| `desvincularDispositivo(db, {userId, id})` | checa posse, `PATCH {unbind_device:true}`. |
| `deletarConta(db, {userId, id})` | checa posse, `DELETE` na Lambda, marca `status='deleted'` local (mantém histórico da venda). |
| `provisionarVenda(db, {linkPaymentId})` | usado pela entrega; ver abaixo. |
| `reenviarProvisionamento(db, {userId, id})` | retenta uma linha `status='failed'`. |

Senha **não é armazenada** em lugar nenhum — é mostrada uma vez na criação manual e enviada
por email na venda. Reset de senha não existe no lovable-auth (limitação conhecida); a saída
para senha perdida é deletar e recriar a conta, e a UI diz isso.

## Camada 4 — Venda pelo link de pagamento

### Taxa de 20%

Ponto único: `criarCheckoutCobranca` em `src/services/payment-link.ts`. Depois de
`resolveCheckoutPricing`, se o plano resolvido tem `deliveryType === 'lovable_account'`, o
cálculo usa `{percentBps: lovable_fee_bps, fixedCents: 0}` no lugar de `feeCfg.cashIn`. O resto do
pipeline (cobrança, `creditCashIn`, extrato) não muda: o vendedor recebe o líquido normalmente
e a venda aparece no extrato como qualquer outra.

`custoGatewayCents` continua vindo de `feeCfg.supplierCashIn` — é custo real do provedor, não
tem relação com a margem da plataforma.

**Links Lovable aceitam apenas PIX.** `acceptsBoleto` e `acceptsCard` são forçados a `false` na
criação, para a regra de taxa e a entrega viverem em um caminho só. Cartão/boleto ficam de fora
do escopo.

### Entrega

`sendDeliveryForLinkPayment` (já compartilhada pelos webhooks OnlyUp, GGPix e Asaas) ganha um
segundo ramo: quando `deliveryType === 'lovable_account'`, chama `provisionarVenda`, que:

1. Verifica idempotência pelo `unique(linkPaymentId)`.
2. Gera senha aleatória (12 bytes base64url).
3. `POST /api/admin/users` com `access_days = plano.lovableAccessDays`.
4. Insere `lovable_accounts` com `source='sale'`, dono = `paymentLinks.userId` (o vendedor).
5. Envia o email de credencial.

Se a Lambda falhar, grava a linha com `status='failed'` e `failureReason`, e **não** relança —
o pagamento já foi creditado e o webhook não deve ser reprocessado por causa disso. A linha
aparece no painel do vendedor com botão "Reenviar".

Email obrigatório: links Lovable forçam `emailFieldMode='required'` no checkout — sem email não
há para onde entregar.

### Email ao comprador

Template novo em `src/lib/email/templates.ts` (`lovableCredentialEmail`), no visual laranja dos
outros templates. Conteúdo: email e senha, validade ("Vitalício" quando `null`), botão de
download da extensão (`lovable_extension_url`) e um aviso em destaque:

> O primeiro dispositivo que entrar nesta conta fica vinculado a ela permanentemente. Faça o
> primeiro login no computador onde você vai usar a extensão.

## Camada 5 — Página `/app/lovable`

Rota nova `src/routes/app.lovable.tsx`, dentro do shell autenticado (`app.tsx`), seguindo os
padrões visuais do painel (laranja `#FF6A00` sobre `#050505`, nunca azul/verde).

**Banner** no topo: título "Créditos Infinitos Lovable", subtítulo "Crie uma conta na extensão
de créditos infinitos para a Lovable", e botão **Baixar Extensão** (desabilitado com tooltip
quando `lovable_extension_url` está vazia).

**Seção "Minhas contas"**
- Form de criação: email, nome (opcional), senha (gerada por padrão, com botão de regerar e
  revelar), validade em `<select>`: Vitalício / 7 / 30 / 90 / 365 / Personalizado.
- Após criar, a senha é exibida uma vez em um bloco copiável com aviso de que não será
  mostrada de novo.
- Lista: email, validade formatada, origem (manual/venda), dispositivo vinculado (sim/não +
  `last_seen_at`), e ações: Estender, Tornar vitalícia, Desvincular dispositivo, Deletar
  (com confirmação por digitação do email).
- Linhas `failed` aparecem em destaque com "Reenviar".

**Seção "Links de revenda"**
- Form: título do link, valor em R$, dias de acesso (mesmo `<select>` da criação), imagem
  opcional. Cria por baixo um `payment_link` + um `link_plan` com
  `delivery_type='lovable_account'`.
- Cálculo ao vivo: "Comprador paga R$ 100,00 · você recebe R$ 80,00 (taxa 20%)".
- Lista dos links do usuário com slug copiável, cliques, vendas e total recebido.

Todas as ações passam por server functions em `src/lib/api/lovable.functions.ts`, com o
`userId` vindo da sessão — nenhum id de conta Lovable é confiado do cliente sem checagem de
posse.

## Erros e estados

| Situação | Tratamento |
|---|---|
| Email já cadastrado no lovable-auth | `409` → mensagem "este email já tem conta Lovable" no form |
| Lambda fora do ar (criação manual) | erro na tela, nada é gravado |
| Lambda fora do ar (venda paga) | linha `failed` + botão Reenviar; dinheiro já creditado |
| Lambda fora do ar (listagem) | mostra dados locais com aviso "não foi possível confirmar a validade agora" |
| Comprador já tem dispositivo vinculado a outra conta | erro só aparece no login dele (`DEVICE_ALREADY_BOUND`); o email de entrega já explica a regra |
| Senha perdida | não há reset; UI orienta deletar e recriar |

## Testes

Vitest, seguindo o padrão do repositório (o baseline local tem falhas pré-existentes por falta
de `DATABASE_URL` — não são regressão).

- `src/services/lovable.test.ts` — CRUD com o client da Lambda mockado: posse (usuário A não
  mexe em conta de B), idempotência do provisionamento, caminho `failed` + reenvio.
- `src/services/payment-link.test.ts` — caso novo: plano Lovable usa 20% em vez da taxa do
  usuário; plano normal continua usando `feeCfg.cashIn`.
- `src/lib/email/templates.test.ts` — o template traz email, senha, validade e URL da extensão.
- `src/services/platform-settings.test.ts` — defaults de `lovable_fee_bps` (2000) e
  `lovable_extension_url` (vazio).

## Segurança

- `LOVABLE_ADMIN_SECRET` e `LOVABLE_API_BASE` só existem no servidor (env da Vercel, marcadas
  Sensitive). Nunca importadas em código que vai ao cliente.
- O segredo é gerado com `openssl rand -base64 36` e gravado nos dois lados (`.env.local` do
  lovable-auth e `vercel env add`). Não entra em nenhum arquivo versionado.
- Senhas geradas com `crypto.randomBytes`, nunca `Math.random`.
- Nenhuma rota pública do LaranjaPay expõe a API admin da Lambda.

## Fora de escopo

- Cartão e boleto em links Lovable.
- Reset/recuperação de senha no lovable-auth.
- Rate limiting na Lambda (limitação conhecida do sistema, não introduzida aqui).
- Cota de contas gratuitas por usuário — decidido que qualquer logado cria à vontade.
