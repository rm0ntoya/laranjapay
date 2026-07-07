# Sistema de emails transacionais (3 triggers) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Disparar 3 emails transacionais novos — boas-vindas (conta criada), PIX recebido (transfer recebida) e conta desativada (suspensão por admin) — reaproveitando a infra de email SMTP já existente em `src/lib/email/`.

**Architecture:** Adiciona 3 templates novos em `src/lib/email/templates.ts` (mesmo padrão simples de `kycApprovedEmail`/`kycRejectedEmail`, sem layout novo) e 3 funções `send*Email` novas em `src/lib/email/send.ts` (mesmo padrão de `sendKycApprovedEmail`). Liga cada uma no ponto de integração certo, sempre best-effort (try/catch + `console.error`, nunca propaga falha de email pra operação de negócio): `signup()` (conta criada — cobre web e mobile, já que `registerMobile()` chama `signup()` internamente), `processPaymentEvent` + `processCobrancaWebhook` (transfer recebida) e `suspenderUsuario()` (conta desativada).

**Tech Stack:** Nodemailer (já em uso, `src/lib/email/smtp.ts`), Vitest com `vi.mock('@/lib/email/send', ...)` pros testes de wiring (mesmo padrão de `src/services/cobranca-envio.test.ts`), Postgres de teste (`src/test/db.ts`) pros testes de service.

## Global Constraints

- **Não criar infra nova de email.** Ver `docs/superpowers/specs/2026-07-06-email-system-design.md` — o projeto já tem SMTP/nodemailer funcionando (`src/lib/email/smtp.ts`, `templates.ts`, `send.ts`). Resend, `src/lib/email/client.ts` e cópia de logo pra `public/` (ideias do brainstorm de 2026-06-18) estão descartadas — não implementar nada disso.
- Todo envio de email é **best-effort**: `try { await sendXEmail(...) } catch (err) { console.error('[algum-contexto] falha ao enviar email', String(err)); }`. Nunca deixar uma falha de SMTP propagar e quebrar signup, confirmação de cash-in ou suspensão de conta.
- Envio de email sempre **fora de transações de banco** (depois do `db.transaction(...)` commitar) — mesmo padrão do push notification em `src/services/webhook.ts:122-138`.
- Templates novos seguem exatamente o padrão HTML de `kycApprovedEmail`/`kycRejectedEmail` (`src/lib/email/templates.ts:157-201`): `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">`, ícone circular, `<h1>`, parágrafos, CTA opcional, rodapé `LaranjaPay · Pagamentos seguros`. Não inventar layout novo.
- Reativação de conta (`reativarUsuario()`) fica **fora de escopo** — não adicionar email pra esse trigger.

---

### Task 1: Template + envio de "conta criada" (welcome email)

**Files:**
- Modify: `src/lib/email/templates.ts`
- Modify: `src/lib/email/templates.test.ts`
- Modify: `src/lib/email/send.ts`
- Modify: `src/services/auth.ts`
- Modify: `src/services/auth.test.ts`

**Interfaces:**
- Produces: `export function welcomeEmail(name: string): EmailContent` (`templates.ts`), `export async function sendWelcomeEmail(to: string, name: string): Promise<void>` (`send.ts`).
- Consumes: `EmailContent` (já exportado por `templates.ts`).

- [ ] **Step 1: Escrever o teste do template (falhando)**

Adicionar a `src/lib/email/templates.test.ts` (arquivo já existe, adicionar ao `describe` existente ou um novo):

```ts
import { welcomeEmail } from '@/lib/email/templates';
// ...
it('welcomeEmail inclui o nome e CTA de acesso', () => {
  const t = welcomeEmail('Maria Souza');
  expect(t.subject).toMatch(/bem-vind/i);
  expect(t.html).toContain('Maria Souza');
  expect(t.html).toContain('/app');
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: FAIL — `welcomeEmail is not exported`.

- [ ] **Step 3: Implementar `welcomeEmail` em `templates.ts`**

Adicionar depois de `kycApprovedEmail` (mesmo arquivo):

```ts
export function welcomeEmail(name: string): EmailContent {
  const subject = 'Bem-vindo(a) à LaranjaPay!';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">
      <div style="background:#E25A12;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:24px">
        <span style="color:#fff;font-size:28px">👋</span>
      </div>
      <h1 style="color:#1a1a1a;font-size:22px;margin:0 0 12px">Bem-vindo(a) à LaranjaPay!</h1>
      <p style="color:#555;font-size:16px;line-height:1.6">Olá ${name}, sua conta foi criada com sucesso.</p>
      <p style="color:#555;font-size:16px;line-height:1.6">Agora você já pode receber e enviar PIX, gerar cobranças e acompanhar tudo pelo painel.</p>
      <a href="${appUrl}/app"
         style="display:inline-block;background:#E25A12;color:#fff;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:700;font-size:16px;margin-top:16px">
        Acessar minha conta →
      </a>
      <p style="color:#999;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Bem-vindo(a) à LaranjaPay! Olá ${name}, sua conta foi criada com sucesso. Acesse: ${appUrl}/app`;
  return { subject, html, text };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: PASS.

- [ ] **Step 5: Implementar `sendWelcomeEmail` em `send.ts`**

Adicionar depois de `sendKycApprovedEmail`:

```ts
export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  const { welcomeEmail } = await import('./templates');
  await deliver(to, welcomeEmail(name));
}
```

- [ ] **Step 6: Escrever o teste de wiring em `signup()` (falhando)**

Adicionar ao `describe('signup', ...)` já existente em `src/services/auth.test.ts` (topo do arquivo já importa `vi` de vitest? conferir e adicionar se faltar):

```ts
import { vi } from 'vitest';

vi.mock('@/lib/email/send', () => ({
  sendWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));
```

E um teste dentro do `describe('signup', ...)`:

```ts
it('dispara o welcome email best-effort após criar a conta', async () => {
  vi.clearAllMocks();
  const { sendWelcomeEmail } = await import('@/lib/email/send');
  await signup(testDb, {
    email: 'novo@teste.com', cpf: '111.444.777-35', password: 'Forte!123',
    username: 'novo_user', fullName: 'Novo Usuário',
  });
  expect(sendWelcomeEmail).toHaveBeenCalledWith('novo@teste.com', 'Novo Usuário');
});

it('signup não lança mesmo se sendWelcomeEmail falhar', async () => {
  const { sendWelcomeEmail } = await import('@/lib/email/send');
  vi.mocked(sendWelcomeEmail).mockRejectedValueOnce(new Error('smtp down'));
  await expect(signup(testDb, {
    email: 'novo2@teste.com', cpf: '222.555.888-46', password: 'Forte!123',
    username: 'novo_user2', fullName: 'Novo Usuário 2',
  })).resolves.toBeDefined();
});
```

(Ajustar CPF de exemplo pra um valor válido conforme o validador `isValidCPF` do arquivo, se o teste acusar `INVALID_CPF` — usar o mesmo CPF de exemplo já usado em outro teste de `signup` no arquivo.)

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/services/auth.test.ts`
Expected: FAIL — `sendWelcomeEmail` nunca é chamado (ainda não ligado em `signup()`).

- [ ] **Step 8: Ligar `sendWelcomeEmail` em `signup()`**

Em `src/services/auth.ts`, dentro de `signup()` (depois do `return await db.transaction(...)`, ou seja, depois que a conta já foi criada e o `try/catch` da race condition já passou):

```ts
export async function signup(db: DB, input: z.infer<typeof signupSchema>): Promise<User> {
  // ... corpo existente até o fim do try/catch da transação ...
  const user = await (async () => {
    try {
      return await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({
          email, cpf, passwordHash, username,
          fullName: parsed.fullName,
          whatsapp: parsed.whatsapp,
          ramoAtuacao: parsed.ramoAtuacao,
          site: parsed.site,
        }).returning();
        await tx.insert(contas).values({ userId: u.id });
        return u;
      });
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === '23505') {
        throw new ConflictError('email ou CPF já cadastrado');
      }
      throw err;
    }
  })();

  try {
    const { sendWelcomeEmail } = await import('@/lib/email/send');
    await sendWelcomeEmail(user.email, user.fullName ?? user.username ?? 'Usuário');
  } catch (err) {
    console.error('[signup] falha ao enviar welcome email', String(err));
  }

  return user;
}
```

(A mudança real é: extrair o `try/catch` da transação pra uma expressão `const user = await (...)()`, e adicionar o bloco de email + `return user` depois. Isso preserva 100% do comportamento de erro existente — só adia o `return` pra depois do envio best-effort.)

- [ ] **Step 9: Rodar e confirmar que passa**

Run: `npx vitest run src/services/auth.test.ts`
Expected: PASS (incluindo os 2 testes novos e todos os pré-existentes).

- [ ] **Step 10: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 11: Commit**

```bash
git add src/lib/email/templates.ts src/lib/email/templates.test.ts src/lib/email/send.ts src/services/auth.ts src/services/auth.test.ts
git commit -m "feat(email): dispara welcome email best-effort apos signup"
```

---

### Task 2: Template + envio de "transfer recebida"

**Files:**
- Modify: `src/lib/email/templates.ts`
- Modify: `src/lib/email/templates.test.ts`
- Modify: `src/lib/email/send.ts`
- Modify: `src/services/webhook.ts`
- Modify: `src/services/webhook.test.ts`
- Modify: `src/services/cobranca.ts`
- Modify: `src/services/cobranca.test.ts`

**Interfaces:**
- Consumes: `EmailContent`, `welcomeEmail`-style pattern (Task 1).
- Produces: `export function transferReceivedEmail(name: string, amountReais: number, contraparte?: string): EmailContent` (`templates.ts`), `export async function sendTransferReceivedEmail(to: string, name: string, amountReais: number, contraparte?: string): Promise<void>` (`send.ts`).

- [ ] **Step 1: Escrever o teste do template (falhando)**

Adicionar a `src/lib/email/templates.test.ts`:

```ts
import { transferReceivedEmail } from '@/lib/email/templates';
// ...
it('transferReceivedEmail inclui o nome, valor formatado e contraparte', () => {
  const t = transferReceivedEmail('João Silva', 150.5, 'Maria Souza');
  expect(t.subject).toMatch(/pix/i);
  expect(t.html).toContain('João Silva');
  expect(t.html).toContain('150,50');
  expect(t.html).toContain('Maria Souza');
});

it('transferReceivedEmail funciona sem contraparte', () => {
  const t = transferReceivedEmail('João Silva', 20);
  expect(t.html).toContain('João Silva');
  expect(t.html).not.toContain('undefined');
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: FAIL — `transferReceivedEmail is not exported`.

- [ ] **Step 3: Implementar `transferReceivedEmail` em `templates.ts`**

```ts
export function transferReceivedEmail(name: string, amountReais: number, contraparte?: string): EmailContent {
  const subject = 'Você recebeu um PIX! — LaranjaPay';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const valorFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amountReais);
  const origem = contraparte ? `de ${contraparte} ` : '';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">
      <div style="background:#10b981;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:24px">
        <span style="color:#fff;font-size:28px">💰</span>
      </div>
      <h1 style="color:#1a1a1a;font-size:22px;margin:0 0 12px">Você recebeu um PIX!</h1>
      <p style="color:#555;font-size:16px;line-height:1.6">Olá ${name}, você recebeu um PIX ${origem}no valor de <strong>${valorFmt}</strong>.</p>
      <a href="${appUrl}/app/extrato"
         style="display:inline-block;background:#10b981;color:#fff;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:700;font-size:16px;margin-top:16px">
        Ver extrato →
      </a>
      <p style="color:#999;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Você recebeu um PIX! Olá ${name}, você recebeu um PIX ${origem}no valor de ${valorFmt}. Veja em: ${appUrl}/app/extrato`;
  return { subject, html, text };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: PASS.

- [ ] **Step 5: Implementar `sendTransferReceivedEmail` em `send.ts`**

```ts
export async function sendTransferReceivedEmail(
  to: string,
  name: string,
  amountReais: number,
  contraparte?: string,
): Promise<void> {
  const { transferReceivedEmail } = await import('./templates');
  await deliver(to, transferReceivedEmail(name, amountReais, contraparte));
}
```

- [ ] **Step 6: Escrever o teste de wiring em `processPaymentEvent` (falhando)**

No topo de `src/services/webhook.test.ts` (verificar se já existe `vi.mock` de email; se não, adicionar):

```ts
import { vi } from 'vitest';

vi.mock('@/lib/email/send', () => ({
  sendTransferReceivedEmail: vi.fn().mockResolvedValue(undefined),
}));
```

Adicionar teste (dentro do `describe` de `processPaymentEvent`, criar `createUser` com `email` conhecido — mesmo padrão de `src/test/factories.ts`):

```ts
it('dispara sendTransferReceivedEmail best-effort após creditar o cash-in', async () => {
  vi.clearAllMocks();
  const { sendTransferReceivedEmail } = await import('@/lib/email/send');
  const { user } = await createUser({});
  await testDb.update(users).set({ email: 'recebedor@teste.com', fullName: 'Recebedor Teste' }).where(eq(users.id, user.id));

  await processPaymentEvent(testDb, {
    providerEventId: 'evt-1', idempotencyKey: 'idem-1', userId: user.id,
    valorBaseCents: 5000, taxaCents: 100, custoGatewayCents: 0, contraparte: 'Pagador X',
  });

  expect(sendTransferReceivedEmail).toHaveBeenCalledWith('recebedor@teste.com', 'Recebedor Teste', 50, 'Pagador X');
});
```

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/services/webhook.test.ts`
Expected: FAIL — `sendTransferReceivedEmail` nunca chamado.

- [ ] **Step 8: Ligar em `processPaymentEvent` (`src/services/webhook.ts`)**

Modificar `processPaymentEvent` pra buscar `email`/`fullName` dentro da transação e disparar o email fora dela (mesmo padrão do push notification em `processTransferEvent`, linhas 122-138 do mesmo arquivo):

```ts
export async function processPaymentEvent(db: DB, ev: PaymentEvent): Promise<{ processed: boolean }> {
  const result = await db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false as const };

    await creditCashIn(tx, {
      userId: ev.userId, idempotencyKey: ev.idempotencyKey,
      valorBaseCents: ev.valorBaseCents, taxaCents: ev.taxaCents,
      custoGatewayCents: ev.custoGatewayCents, provider: ev.provider ?? 'onlyup',
      contraparte: ev.contraparte, providerRef: ev.providerRef,
    });

    await criarNotificacao(tx, ev.userId, {
      tipo: 'pix_recebido',
      titulo: 'PIX recebido',
      mensagem: `Você recebeu um PIX de ${formatBRL(ev.valorBaseCents)}.`,
    });

    // ... bloco existente de enqueueWebhook pro apiApp, sem mudança ...

    const [u] = await tx.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, ev.userId));

    return { processed: true as const, email: u?.email, fullName: u?.fullName ?? u?.username ?? 'Usuário' };
  });

  if (result.processed && result.email) {
    try {
      const { sendTransferReceivedEmail } = await import('@/lib/email/send');
      await sendTransferReceivedEmail(result.email, result.fullName, ev.valorBaseCents / 100, ev.contraparte);
    } catch (err) {
      console.error('[processPaymentEvent] falha ao enviar email de PIX recebido', String(err));
    }
  }

  return { processed: result.processed };
}
```

(Precisa adicionar `users` ao import de `@/db/schema` no topo do arquivo, se ainda não importado.)

- [ ] **Step 9: Rodar e confirmar que passa**

Run: `npx vitest run src/services/webhook.test.ts`
Expected: PASS.

- [ ] **Step 10: Escrever o teste de wiring em `processCobrancaWebhook` (falhando)**

Em `src/services/cobranca.test.ts`, adicionar o mesmo `vi.mock('@/lib/email/send', ...)` (se o arquivo ainda não mockar email; se `sendCobrancaEmail` já estiver mockado ali, só adicionar `sendTransferReceivedEmail` ao mock existente) e um teste:

```ts
it('dispara sendTransferReceivedEmail best-effort ao pagar uma cobrança', async () => {
  vi.clearAllMocks();
  const { sendTransferReceivedEmail } = await import('@/lib/email/send');
  const { user } = await createUser({ saldo: 0 });
  await testDb.update(users).set({ email: 'recebedor2@teste.com', fullName: 'Recebedor Dois' }).where(eq(users.id, user.id));

  const bspay = createMockGgpix();
  const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

  await processCobrancaWebhook(testDb, {
    providerEventId: 'evt-cob-email-1', externalId: cob.id, status: 'PAID', contraparte: 'Cliente Y',
  });

  expect(sendTransferReceivedEmail).toHaveBeenCalledWith('recebedor2@teste.com', 'Recebedor Dois', expect.any(Number), 'Cliente Y');
});
```

(`createMockGgpix`, `criarCobranca` e a constante `POSTBACK` já são importados/definidos no topo de `src/services/cobranca.test.ts` — mesmo setup usado em `describe('processCobrancaWebhook', ...)`, teste `'credits the user and marks the cobrança as paid'`, linhas 283-299.)

- [ ] **Step 11: Rodar e confirmar que falha**

Run: `npx vitest run src/services/cobranca.test.ts`
Expected: FAIL.

- [ ] **Step 12: Ligar em `processCobrancaWebhook` (`src/services/cobranca.ts`)**

Mesma técnica: dentro da transação, além do que já existe, selecionar `email`/`fullName` do `cob.userId`; fora da transação (depois do `return db.transaction(...)`), disparar o email best-effort usando o valor líquido/base creditado (`cob.valorBaseCents`) e `ev.contraparte`. Seguir exatamente o mesmo formato do Step 8 (buscar dentro, enviar fora, try/catch com `console.error`).

- [ ] **Step 13: Rodar e confirmar que passa**

Run: `npx vitest run src/services/cobranca.test.ts`
Expected: PASS.

- [ ] **Step 14: Type-check + suíte completa dos arquivos tocados**

Run: `npx tsc --noEmit && npx vitest run src/lib/email/templates.test.ts src/services/webhook.test.ts src/services/cobranca.test.ts`
Expected: sem erros de tipo, tudo passando.

- [ ] **Step 15: Commit**

```bash
git add src/lib/email/templates.ts src/lib/email/templates.test.ts src/lib/email/send.ts src/services/webhook.ts src/services/webhook.test.ts src/services/cobranca.ts src/services/cobranca.test.ts
git commit -m "feat(email): dispara email de PIX recebido nos dois fluxos de cash-in"
```

---

### Task 3: Template + envio de "conta desativada"

**Files:**
- Modify: `src/lib/email/templates.ts`
- Modify: `src/lib/email/templates.test.ts`
- Modify: `src/lib/email/send.ts`
- Modify: `src/services/admin/usuarios.ts`
- Modify: `src/services/admin/usuarios.test.ts`

**Interfaces:**
- Produces: `export function accountDeactivatedEmail(name: string): EmailContent` (`templates.ts`), `export async function sendAccountDeactivatedEmail(to: string, name: string): Promise<void>` (`send.ts`).

- [ ] **Step 1: Escrever o teste do template (falhando)**

Adicionar a `src/lib/email/templates.test.ts`:

```ts
import { accountDeactivatedEmail } from '@/lib/email/templates';
// ...
it('accountDeactivatedEmail inclui o nome e o contato de suporte', () => {
  const t = accountDeactivatedEmail('Carlos Mendes');
  expect(t.subject).toMatch(/desativad/i);
  expect(t.html).toContain('Carlos Mendes');
  expect(t.html).toContain('suporte@laranja.site');
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: FAIL — `accountDeactivatedEmail is not exported`.

- [ ] **Step 3: Implementar `accountDeactivatedEmail` em `templates.ts`**

```ts
export function accountDeactivatedEmail(name: string): EmailContent {
  const subject = 'Sua conta foi desativada — LaranjaPay';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">
      <div style="background:#f59e0b;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:24px">
        <span style="color:#fff;font-size:28px">!</span>
      </div>
      <h1 style="color:#1a1a1a;font-size:22px;margin:0 0 12px">Sua conta foi desativada</h1>
      <p style="color:#555;font-size:16px;line-height:1.6">Olá ${name}, sua conta na LaranjaPay foi desativada por um administrador e o acesso foi suspenso.</p>
      <p style="color:#555;font-size:16px;line-height:1.6">Se você acredita que isso foi um engano, entre em contato com nosso suporte em <strong>suporte@laranja.site</strong>.</p>
      <p style="color:#999;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Sua conta foi desativada. Olá ${name}, sua conta na LaranjaPay foi desativada por um administrador. Dúvidas: suporte@laranja.site`;
  return { subject, html, text };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/email/templates.test.ts`
Expected: PASS.

- [ ] **Step 5: Implementar `sendAccountDeactivatedEmail` em `send.ts`**

```ts
export async function sendAccountDeactivatedEmail(to: string, name: string): Promise<void> {
  const { accountDeactivatedEmail } = await import('./templates');
  await deliver(to, accountDeactivatedEmail(name));
}
```

- [ ] **Step 6: Escrever o teste de wiring em `suspenderUsuario` (falhando)**

Em `src/services/admin/usuarios.test.ts`, adicionar:

```ts
import { vi } from 'vitest';

vi.mock('@/lib/email/send', () => ({
  sendAccountDeactivatedEmail: vi.fn().mockResolvedValue(undefined),
}));
```

E um teste (no `describe('admin/usuarios ações', ...)` já existente):

```ts
it('dispara sendAccountDeactivatedEmail best-effort ao suspender', async () => {
  vi.clearAllMocks();
  const { sendAccountDeactivatedEmail } = await import('@/lib/email/send');
  const { user } = await createUser({});
  await testDb.update(users).set({ email: 'suspenso@teste.com', fullName: 'Suspenso Teste' }).where(eq(users.id, user.id));

  await suspenderUsuario(testDb, user.id);

  expect(sendAccountDeactivatedEmail).toHaveBeenCalledWith('suspenso@teste.com', 'Suspenso Teste');
});
```

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/services/admin/usuarios.test.ts`
Expected: FAIL.

- [ ] **Step 8: Ligar em `suspenderUsuario` (`src/services/admin/usuarios.ts`)**

```ts
export async function suspenderUsuario(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ status: 'suspended' }).where(eq(users.id, userId));

  try {
    const [u] = await db.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, userId));
    if (u?.email) {
      const { sendAccountDeactivatedEmail } = await import('@/lib/email/send');
      await sendAccountDeactivatedEmail(u.email, u.fullName ?? u.username ?? 'Usuário');
    }
  } catch (err) {
    console.error('[suspenderUsuario] falha ao enviar email de conta desativada', String(err));
  }
}
```

- [ ] **Step 9: Rodar e confirmar que passa**

Run: `npx vitest run src/services/admin/usuarios.test.ts`
Expected: PASS (incluindo o teste pré-existente `suspende e reativa`, que não deve quebrar).

- [ ] **Step 10: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 11: Commit**

```bash
git add src/lib/email/templates.ts src/lib/email/templates.test.ts src/lib/email/send.ts src/services/admin/usuarios.ts src/services/admin/usuarios.test.ts
git commit -m "feat(email): dispara email de conta desativada ao suspender usuario"
```

---

### Task 4: Deploy

**Files:** nenhum (só operação de deploy).

- [ ] **Step 1: Rodar a suíte completa antes de subir**

Run: `npx tsc --noEmit && npx vitest run`
Expected: sem erros de tipo, todos os testes com DB disponível passando.

- [ ] **Step 2: Confirmar que as env vars de SMTP existem em produção**

Run: `vercel env ls production | grep SMTP` (ou equivalente) — confirmar `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM` já configuradas (devem estar, já que verificação de email e reset de senha já funcionam em produção hoje).

- [ ] **Step 3: Deploy**

Run: `vercel --prod --yes --archive=tgz`

- [ ] **Step 4: Smoke test manual**

Criar uma conta de teste em produção e confirmar o recebimento do welcome email; simular/observar um PIX recebido real e confirmar o email de "PIX recebido"; suspender uma conta de teste via painel admin e confirmar o email de "conta desativada".
