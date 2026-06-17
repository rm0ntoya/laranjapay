# Transferência Interna LaranjaPay — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir transferência de saldo entre usuários LaranjaPay sem taxa: o remetente informa o username do destinatário, o sistema resolve o nome, o remetente confirma com a chave de segurança (PIN 6 dígitos), e o saldo é movido atomicamente sem passar pelo BSPay.

**Architecture:** Novo service `src/services/transferencia-interna.ts` com uma DB transaction atômica (débito no remetente + crédito no destinatário). Server function `src/lib/api/transferencia.functions.ts`. Nova rota `src/routes/app.transferir.tsx` com fluxo de 3 passos: lookup de username → valor → confirmação com PIN. `buscarPorUsername` já existe em `src/services/username.ts`. Sem chamada ao BSPay.

**Tech Stack:** TanStack Start, React, TypeScript, Drizzle ORM (Postgres/Neon), Vitest, Zod, Tailwind, shadcn/ui

---

## Convenções do codebase

- `direcao` enum: `cash_in | cash_out` — transferências usam `cash_out` no remetente e `cash_in` no destinatário
- `taxaCents: 0`, `custoBspayCents: 0` — sem taxa
- `contraparte` = `@username` do outro lado (ex: `@joao`)
- `idempotencyKey` único por transação: remetente usa `transfer:{uuid}`, destinatário usa `transfer:{uuid}:credit`
- `estado: 'completed'` direto — transferências internas são síncronas
- `ledgerCategoria` = `'bruto'` para ambas as linhas de ledger
- `verifySecurityKey(db, userId, key)` lança `SecurityKeyLockedError` se travada, retorna `false` se incorreta
- `assertKycApproved` está em `src/services/gating.ts`
- `buscarPorUsername(db, raw)` retorna `{ id, username, nome, iniciais } | null` — só usuários KYC approved + active
- Rate limit via `checkRateLimit(key, { limit, windowMs })` de `src/lib/server/rate-limit`
- `DomainError(msg, code)`, `SecurityKeyError`, `SecurityKeyLockedError`, `InsufficientFundsError`, `DailyLimitExceededError`, `NotFoundError` de `src/lib/errors`

---

## Task 1: Service transferencia-interna.ts (TDD)

**Files:**
- Create: `src/services/transferencia-interna.ts`
- Create: `src/services/transferencia-interna.test.ts`

- [ ] **Step 1: Escrever testes que falham**

Criar `src/services/transferencia-interna.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { ensureMigrated, truncateAll, createUser, testDb } from '@/test/helpers';
import { transferirInterno } from './transferencia-interna';
import { getSaldo } from './ledger';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

beforeAll(async () => {
  await ensureMigrated();
});

describe('transferirInterno', () => {
  it('debita remetente e credita destinatário sem taxa', async () => {
    await truncateAll();
    const { user: sender, conta: senderConta } = await createUser({ saldo: 10000 });
    const { user: receiver } = await createUser({ saldo: 0 });

    // definir username para ambos
    await testDb.update(users).set({ username: 'sender_u', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'receiver_u', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    await transferirInterno(testDb, {
      fromUserId: sender.id,
      toUserId: receiver.id,
      toUsername: 'receiver_u',
      fromUsername: 'sender_u',
      amountCents: 5000,
      idempotencyKey: 'test-idem-1',
    });

    const saldoSender = await getSaldo(testDb, sender.id);
    const saldoReceiver = await getSaldo(testDb, receiver.id);

    expect(saldoSender).toBe(5000);
    expect(saldoReceiver).toBe(5000);
  });

  it('lança InsufficientFundsError se saldo insuficiente', async () => {
    await truncateAll();
    const { user: sender } = await createUser({ saldo: 100 });
    const { user: receiver } = await createUser({ saldo: 0 });
    await testDb.update(users).set({ username: 's2', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'r2', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    await expect(transferirInterno(testDb, {
      fromUserId: sender.id,
      toUserId: receiver.id,
      toUsername: 'r2',
      fromUsername: 's2',
      amountCents: 200,
      idempotencyKey: 'test-idem-2',
    })).rejects.toThrow('InsufficientFundsError');
  });

  it('é idempotente com mesma idempotencyKey', async () => {
    await truncateAll();
    const { user: sender } = await createUser({ saldo: 10000 });
    const { user: receiver } = await createUser({ saldo: 0 });
    await testDb.update(users).set({ username: 's3', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'r3', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    const args = {
      fromUserId: sender.id, toUserId: receiver.id,
      toUsername: 'r3', fromUsername: 's3',
      amountCents: 1000, idempotencyKey: 'test-idem-3',
    };
    await transferirInterno(testDb, args);
    await transferirInterno(testDb, args); // segunda chamada — idempotente

    const saldoSender = await getSaldo(testDb, sender.id);
    expect(saldoSender).toBe(9000); // só debitou 1x
  });
});
```

- [ ] **Step 2: Rodar para confirmar FALHA**

```bash
npm test -- src/services/transferencia-interna.test.ts
```

Saída esperada: FAIL — `Cannot find module './transferencia-interna'`.

- [ ] **Step 3: Implementar o service**

Criar `src/services/transferencia-interna.ts`:

```ts
import { eq, and, gte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { contas, transacoes, ledgerEntries } from '@/db/schema';
import { InsufficientFundsError, DailyLimitExceededError, DomainError } from '@/lib/errors';

export interface TransferirInternoInput {
  fromUserId: string;
  toUserId: string;
  fromUsername: string;
  toUsername: string;
  amountCents: number;
  idempotencyKey: string;
}

export interface TransferirInternoResult {
  outTxId: string;
  inTxId: string;
  duplicate: boolean;
}

export async function transferirInterno(db: DB, input: TransferirInternoInput): Promise<TransferirInternoResult> {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor deve ser positivo', 'INVALID_AMOUNT');
  }
  if (input.fromUserId === input.toUserId) {
    throw new DomainError('não é possível transferir para si mesmo', 'SELF_TRANSFER');
  }

  const outKey = input.idempotencyKey;
  const inKey = `${input.idempotencyKey}:credit`;

  return db.transaction(async (tx) => {
    // Idempotência: verifica se a transação de saída já existe
    const [existingOut] = await tx.select({ id: transacoes.id })
      .from(transacoes).where(eq(transacoes.idempotencyKey, outKey));
    if (existingOut) {
      const [existingIn] = await tx.select({ id: transacoes.id })
        .from(transacoes).where(eq(transacoes.idempotencyKey, inKey));
      return { outTxId: existingOut.id, inTxId: existingIn?.id ?? '', duplicate: true };
    }

    // INSERT da transação de saída no remetente
    const [outTx] = await tx.insert(transacoes).values({
      userId: input.fromUserId,
      direcao: 'cash_out',
      estado: 'completed',
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoBspayCents: 0,
      liquidoCents: -input.amountCents,
      contraparte: `@${input.toUsername}`,
      idempotencyKey: outKey,
    }).returning();

    // Buscar conta do remetente
    const [fromConta] = await tx.select().from(contas).where(eq(contas.userId, input.fromUserId));

    // Checar limite diário (excluindo esta transação)
    const dayRows = await tx.execute<{ sum: number }>(sql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${input.fromUserId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${outTx.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `) as unknown as Array<{ sum: number }>;
    const dayTotal = Number(dayRows[0]?.sum ?? 0);
    if (dayTotal + input.amountCents > fromConta.dailyLimitCents) throw new DailyLimitExceededError();

    // Débito condicional no remetente (garante sem overdraft)
    const updated = await tx.update(contas)
      .set({
        saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${input.amountCents}`,
        updatedAt: new Date(),
      })
      .where(and(eq(contas.userId, input.fromUserId), gte(contas.saldoDisponivelCents, input.amountCents)))
      .returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError();

    // Ledger do remetente
    await tx.insert(ledgerEntries).values({
      contaId: fromConta.id, transacaoId: outTx.id, categoria: 'bruto', valorCents: -input.amountCents,
    });

    // INSERT da transação de entrada no destinatário
    const [inTx] = await tx.insert(transacoes).values({
      userId: input.toUserId,
      direcao: 'cash_in',
      estado: 'completed',
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoBspayCents: 0,
      liquidoCents: input.amountCents,
      contraparte: `@${input.fromUsername}`,
      idempotencyKey: inKey,
    }).returning();

    // Creditar destinatário
    const [toConta] = await tx.select().from(contas).where(eq(contas.userId, input.toUserId));
    await tx.update(contas)
      .set({
        saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${input.amountCents}`,
        updatedAt: new Date(),
      })
      .where(eq(contas.userId, input.toUserId));

    // Ledger do destinatário
    await tx.insert(ledgerEntries).values({
      contaId: toConta.id, transacaoId: inTx.id, categoria: 'bruto', valorCents: input.amountCents,
    });

    return { outTxId: outTx.id, inTxId: inTx.id, duplicate: false };
  });
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test -- src/services/transferencia-interna.test.ts
```

Saída esperada: 3 testes PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/transferencia-interna.ts src/services/transferencia-interna.test.ts
git commit -m "feat: transferencia-interna service — atomic debit+credit, idempotent, no fee"
```

---

## Task 2: Server function transferencia.functions.ts

**Files:**
- Create: `src/lib/api/transferencia.functions.ts`

- [ ] **Step 1: Criar o arquivo**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Resolve username → dados públicos do usuário. Retorna null se não encontrado. */
export const resolveUsernameFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ username: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { buscarPorUsername } = await import('@/services/username');
    const db = getDb();
    const found = await buscarPorUsername(db, data.username);
    if (!found || found.id === context.userId) return null;
    return { id: found.id, username: found.username, nome: found.nome, iniciais: found.iniciais };
  });

/** Executa a transferência interna após verificação da chave de segurança. */
export const criarTransferenciaInternaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    toUserId: z.string().uuid(),
    toUsername: z.string().min(1),
    valorReais: z.number().positive(),
    securityKey: z.string().length(6),
    idempotencyKey: z.string().uuid(),
  }))
  .handler(async ({ data, context }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');

    if (!checkRateLimit(`transferencia:${context.userId}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }

    const { getDb } = await import('@/lib/server/db.server');
    const { verifySecurityKey } = await import('@/services/security-key');
    const { transferirInterno } = await import('@/services/transferencia-interna');
    const { assertKycApproved } = await import('@/services/gating');
    const { buscarPorUsername } = await import('@/services/username');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');

    const db = getDb();

    await assertKycApproved(db, context.userId);

    const ok = await verifySecurityKey(db, context.userId, data.securityKey);
    if (!ok) {
      const { SecurityKeyError } = await import('@/lib/errors');
      throw new SecurityKeyError();
    }

    // Verificar que o destinatário ainda existe e está ativo no momento da execução
    const recipient = await buscarPorUsername(db, data.toUsername);
    if (!recipient || recipient.id !== data.toUserId) {
      throw new DomainError('destinatário não encontrado ou inativo', 'RECIPIENT_NOT_FOUND');
    }

    // Buscar username do remetente
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [senderRow] = await db.select({ username: users.username }).from(users).where(eq(users.id, context.userId));
    const fromUsername = senderRow?.username ?? context.userId;

    const result = await transferirInterno(db, {
      fromUserId: context.userId,
      toUserId: data.toUserId,
      fromUsername,
      toUsername: recipient.username,
      amountCents: reaisToCents(data.valorReais),
      idempotencyKey: data.idempotencyKey,
    });

    return {
      outTxId: result.outTxId,
      valor: centsToReais(reaisToCents(data.valorReais)),
      duplicate: result.duplicate,
    };
  });
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/transferencia.functions.ts
git commit -m "feat: transferencia server functions — username resolve + internal transfer"
```

---

## Task 3: Rota app.transferir.tsx

**Files:**
- Create: `src/routes/app.transferir.tsx`

- [ ] **Step 1: Criar a rota**

```tsx
import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { ArrowLeft, Users, CheckCircle2, Loader2, Eye, EyeOff, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveUsernameFn, criarTransferenciaInternaFn } from '@/lib/api/transferencia.functions';

export const Route = createFileRoute('/app/transferir')({
  head: () => ({ meta: [{ title: 'Transferir — LaranjaPay' }] }),
  component: Transferir,
});

function formatBRL(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

interface Recipient {
  id: string;
  username: string;
  nome: string | null;
  iniciais: string;
}

function Transferir() {
  const [step, setStep] = useState(1);
  const [usernameInput, setUsernameInput] = useState('');
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [searching, setSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [valor, setValor] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const numericValor = Number(valor.replace(/\D/g, '')) / 100;

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '');
  };

  const buscarUsuario = async () => {
    if (!usernameInput.trim()) return;
    setSearching(true);
    setNotFound(false);
    setRecipient(null);
    try {
      const result = await resolveUsernameFn({ data: { username: usernameInput.trim() } });
      if (result) {
        setRecipient(result);
        setStep(2);
      } else {
        setNotFound(true);
      }
    } catch {
      setNotFound(true);
    } finally {
      setSearching(false);
    }
  };

  const confirmar = async () => {
    if (pin.length !== 6) {
      setError('Insira a chave de segurança de 6 dígitos.');
      return;
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setLoading(true);
    setError('');
    try {
      await criarTransferenciaInternaFn({
        data: {
          toUserId: recipient!.id,
          toUsername: recipient!.username,
          valorReais: numericValor,
          securityKey: pin,
          idempotencyKey: idempotencyKeyRef.current!,
        },
      });
      setDone(true);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;
      if (code === 'SECURITY_KEY_INVALID') {
        setError('Chave de segurança incorreta.');
      } else if (code === 'SECURITY_KEY_LOCKED') {
        setError('Chave de segurança bloqueada por muitas tentativas. Tente em 15 minutos.');
      } else if (code === 'INSUFFICIENT_FUNDS') {
        setError('Saldo insuficiente para esta transferência.');
        idempotencyKeyRef.current = null;
      } else if (code === 'DAILY_LIMIT_EXCEEDED') {
        setError('Limite diário atingido.');
        idempotencyKeyRef.current = null;
      } else if (code === 'RECIPIENT_NOT_FOUND') {
        setError('Destinatário não encontrado.');
        setStep(1);
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? 'Não foi possível concluir a transferência. Tente novamente.');
        idempotencyKeyRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };

  if (done && recipient) {
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-500" />
          <h2 className="mt-3 text-xl font-bold text-foreground">Transferência realizada!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(numericValor)} enviados para{' '}
            <span className="font-semibold text-foreground">{recipient.nome ?? `@${recipient.username}`}</span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Sem taxa — transferência interna LaranjaPay</p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              to="/app/extrato"
              className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
            >
              Ver no extrato
            </Link>
            <Link
              to="/app"
              className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
            >
              Voltar ao início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-3xl border border-border bg-card p-6">
        {/* Header */}
        <div className="mb-5 flex items-center gap-3">
          {step > 1 ? (
            <button
              onClick={() => { setStep(step - 1); setError(''); }}
              aria-label="Voltar"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <Users className="h-5 w-5" />
            </span>
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground">Transferir LaranjaPay</h2>
            <p className="text-xs text-muted-foreground">
              {step === 1 ? 'Sem taxa entre usuários' : `Passo ${step} de 3`}
            </p>
          </div>
        </div>

        {/* Progress */}
        <div className="mb-6 flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <div key={s} className={cn('h-1.5 flex-1 rounded-full', s <= step ? 'bg-gradient-brand' : 'bg-muted')} />
          ))}
        </div>

        {/* Step 1: buscar usuário */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Username do destinatário</label>
              <div className="flex gap-2">
                <input
                  value={usernameInput}
                  onChange={(e) => { setUsernameInput(e.target.value); setNotFound(false); }}
                  onKeyDown={(e) => e.key === 'Enter' && buscarUsuario()}
                  placeholder="@joao ou joao"
                  className="h-11 flex-1 rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
                <button
                  onClick={buscarUsuario}
                  disabled={searching || !usernameInput.trim()}
                  className="h-11 px-4 rounded-xl bg-gradient-brand text-primary-foreground disabled:opacity-50"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </button>
              </div>
              {notFound && (
                <p role="alert" className="mt-1.5 text-sm text-destructive">
                  Usuário não encontrado ou inativo.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 2: valor */}
        {step === 2 && recipient && (
          <div className="space-y-4">
            {/* Destinatário */}
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lp-orange/10 text-sm font-bold text-lp-orange">
                {recipient.iniciais}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{recipient.nome ?? `@${recipient.username}`}</p>
                <p className="text-xs text-muted-foreground">@{recipient.username} · LaranjaPay</p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">R$</span>
                <input
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => handleValor(e.target.value)}
                  placeholder="0,00"
                  className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Sem taxa — transferência interna</p>
            </div>

            <button
              onClick={() => numericValor >= 0.01 && setStep(3)}
              disabled={numericValor < 0.01}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        )}

        {/* Step 3: confirmação com PIN */}
        {step === 3 && recipient && (
          <div className="space-y-4">
            {/* Resumo */}
            <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Para</span>
                <span className="font-semibold text-foreground">
                  {recipient.nome ?? `@${recipient.username}`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Valor</span>
                <span className="text-xl font-bold tabular-nums text-foreground">{formatBRL(numericValor)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Taxa</span>
                <span className="font-medium text-green-600">Grátis</span>
              </div>
              <button onClick={() => setStep(2)} className="text-xs font-medium text-lp-orange hover:underline">
                Revisar
              </button>
            </div>

            {/* PIN */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Chave de segurança</label>
              <div className="relative">
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={pin}
                  maxLength={6}
                  onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }}
                  placeholder="••••••"
                  className="h-11 w-full rounded-xl border border-border bg-background px-4 pr-11 text-lg tracking-[0.4em] text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Ocultar' : 'Mostrar'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Senha de 6 dígitos definida nas configurações.</p>
              {error && <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
            </div>

            <button
              onClick={confirmar}
              disabled={loading || pin.length !== 6}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar transferência'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.transferir.tsx
git commit -m "feat: rota app.transferir — transferência interna LaranjaPay 3 passos"
```

---

## Task 4: Adicionar ao AppShell NAV e routeTree

**Files:**
- Modify: `src/components/app/AppShell.tsx`

- [ ] **Step 1: Adicionar import do ícone**

No topo do AppShell.tsx, verificar que `ArrowLeftRight` está importado de `lucide-react`. Se não estiver, adicionar à lista de imports:
```ts
import { ..., ArrowLeftRight } from 'lucide-react';
```

- [ ] **Step 2: Adicionar ao array NAV**

Encontrar no array NAV:
```ts
{ to: "/app/enviar", label: "Enviar", icon: ArrowUpRight, action: "send" },
```

Adicionar logo abaixo:
```ts
{ to: "/app/transferir", label: "Transferir", icon: ArrowLeftRight },
```

- [ ] **Step 3: Adicionar ao PAGE_TITLES**

Encontrar:
```ts
"/app/enviar": "Enviar",
```

Adicionar abaixo:
```ts
"/app/transferir": "Transferir",
```

- [ ] **Step 4: Rodar dev e verificar que a rota aparece no sidebar**

```bash
npm run dev
```

Abrir `http://localhost:3000/app/transferir` — deve aparecer o formulário.

- [ ] **Step 5: Commit**

```bash
git add src/components/app/AppShell.tsx
git commit -m "feat: add Transferir to AppShell nav"
```

---

## Task 5: Deploy e validação

- [ ] **Step 1: Build**

```bash
npm run build
```

Saída esperada: sem erros.

- [ ] **Step 2: Deploy**

```bash
vercel --prod
```

- [ ] **Step 3: Validar em produção**

1. Acessar `/app/transferir`
2. Step 1: Digitar username de outro usuário LaranjaPay → deve aparecer nome
3. Step 2: Digitar valor → deve mostrar "Taxa: Grátis"
4. Step 3: Inserir PIN correto → deve mostrar tela de sucesso
5. Verificar extrato de ambas as contas: remetente mostra `cash_out` para `@username`, destinatário mostra `cash_in` de `@username`

- [ ] **Step 4: Commit final**

```bash
git add -A
git commit -m "feat: transferência interna LaranjaPay — sem taxa, atômica, com chave de segurança"
```
