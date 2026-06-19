# Carteiras de Criptomoedas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar carteiras de criptomoedas multi-moeda à LaranjaPay sobre a BSPay — receber, guardar, enviar e converter cripto↔BRL, com markup de revenda.

**Architecture:** Saldos por (usuário × ativo × rede) em unidades-base `bigint`. Registry config-driven de ativos. Camada de serviço agnóstica de transporte (API-ready), espelhando o padrão atômico/idempotente de `ledger.ts`. Cliente BSPay estendido reaproveitando OAuth/proxy/HMAC existentes. UI no dashboard do app.

**Tech Stack:** TanStack Start (SSR) + TanStack Router (file routes), Drizzle ORM + Postgres, Vitest, drizzle-kit (migrations), iron-session, lucide-react, framer-motion, `qrcode`.

**Spec:** `docs/superpowers/specs/2026-06-17-crypto-wallets-design.md`

**Convenções deste codebase:**
- Testes de serviço usam `@/test/db` (`ensureMigrated`, `truncateAll`, `testDb`) e `@/test/factories` (`createUser`).
- Valores monetários cripto **sempre** `bigint` em unidades-base. Conversão humano↔base via strings. **Nunca `number`/`float`.**
- Erros de domínio via `DomainError`/`InsufficientFundsError` de `@/lib/errors`.
- `pnpm test <arquivo>` roda um teste; migrations geradas com `pnpm db:generate` e aplicadas no test DB por `ensureMigrated()`.

---

## File Structure

**Criar:**
- `src/lib/crypto/assets.ts` — registry de ativos + helpers de precisão/validação.
- `src/lib/crypto/assets.test.ts` — testes de precisão e validação de endereço.
- `src/db/schema/crypto.ts` — tabelas `crypto_wallets`, `crypto_transactions`, `crypto_ledger_entries` + enums.
- `src/services/crypto-ledger.ts` — mutações de saldo atômicas/idempotentes em unidades-base.
- `src/services/crypto-ledger.test.ts` — testes do ledger cripto.
- `src/services/crypto-wallet.ts` — orquestração serviço + BSPay (deposit/withdraw/convert).
- `src/services/crypto-wallet.test.ts` — testes de orquestração com mock BSPay.
- `src/domain/crypto/crypto-fee-config.ts` — defaults e tipos de taxa cripto.
- `src/lib/api/crypto.functions.ts` — server functions (fronteira p/ a UI; API-ready).
- `src/routes/api/webhook/bspay-crypto.$token.ts` — webhook de cripto.
- `src/routes/app.cripto.tsx` — layout/outlet da seção.
- `src/routes/app.cripto.index.tsx` — lista de carteiras.
- `src/routes/app.cripto.receber.tsx` — receber (endereço + QR).
- `src/routes/app.cripto.enviar.tsx` — enviar.
- `src/routes/app.cripto.converter.tsx` — converter.
- `src/routes/app.cripto.$id.tsx` — detalhe da transação.

**Modificar:**
- `src/lib/bspay/types.ts` — estender `BspayClient` com métodos cripto.
- `src/lib/bspay/mock.ts` — implementações fake cripto.
- `src/lib/bspay/real.ts` — implementações reais cripto.
- `src/services/fee.ts` — `resolveCryptoFeeConfig` + `computeCryptoFee`.
- `src/db/schema/index.ts` — exportar `./crypto`.
- `src/test/db.ts` — adicionar tabelas cripto ao `truncateAll`.
- `src/test/factories.ts` — helper `createCryptoWallet`.
- `src/components/app/AppShell.tsx` — item de nav "Cripto".

---

## Phase 1 — Registry & Precisão

### Task 1: Registry de ativos + conversão de unidades-base

**Files:**
- Create: `src/lib/crypto/assets.ts`
- Test: `src/lib/crypto/assets.test.ts`

- [ ] **Step 1: Escrever os testes falhando**

```ts
// src/lib/crypto/assets.test.ts
import { describe, it, expect } from 'vitest';
import { getAsset, toBaseUnits, fromBaseUnits, listAssets } from '@/lib/crypto/assets';

describe('getAsset', () => {
  it('resolve por symbol+network', () => {
    expect(getAsset('USDT', 'tron')?.decimals).toBe(6);
    expect(getAsset('BTC', 'bitcoin')?.decimals).toBe(8);
    expect(getAsset('ETH', 'ethereum')?.decimals).toBe(18);
  });
  it('retorna undefined p/ par inexistente', () => {
    expect(getAsset('BTC', 'tron')).toBeUndefined();
  });
});

describe('toBaseUnits / fromBaseUnits (sem float drift)', () => {
  it('USDT 6 casas', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(toBaseUnits('1.5', a)).toBe(1_500_000n);
    expect(toBaseUnits('0.000001', a)).toBe(1n);
    expect(fromBaseUnits(1_500_000n, a)).toBe('1.5');
    expect(fromBaseUnits(1n, a)).toBe('0.000001');
  });
  it('BTC 8 casas', () => {
    const a = getAsset('BTC', 'bitcoin')!;
    expect(toBaseUnits('0.00000001', a)).toBe(1n);
    expect(fromBaseUnits(123_456_789n, a)).toBe('1.23456789');
  });
  it('ETH 18 casas sem perda', () => {
    const a = getAsset('ETH', 'ethereum')!;
    expect(toBaseUnits('1', a)).toBe(1_000_000_000_000_000_000n);
    expect(fromBaseUnits(1_000_000_000_000_000_000n, a)).toBe('1');
  });
  it('trunca casas excedentes (não arredonda p/ cima)', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(toBaseUnits('1.9999999', a)).toBe(1_999_999n); // 7ª casa descartada
  });
  it('rejeita valor negativo ou não-numérico', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(() => toBaseUnits('-1', a)).toThrow();
    expect(() => toBaseUnits('abc', a)).toThrow();
  });
  it('remove zeros à direita na exibição', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(fromBaseUnits(1_000_000n, a)).toBe('1');
    expect(fromBaseUnits(1_200_000n, a)).toBe('1.2');
  });
});

describe('listAssets', () => {
  it('lista todos os ativos habilitados', () => {
    const all = listAssets();
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.every((a) => a.enabled)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/lib/crypto/assets.test.ts`
Expected: FAIL — `Cannot find module '@/lib/crypto/assets'`.

- [ ] **Step 3: Implementar o registry e helpers**

```ts
// src/lib/crypto/assets.ts
export interface CryptoAsset {
  symbol: string;
  network: string;
  decimals: number;
  minConf: number;
  label: string;
  addressRegex: RegExp;
  enabled: boolean;
}

// Regex por família de rede. EVM = 0x + 40 hex. Reutilizadas abaixo.
const EVM = /^0x[a-fA-F0-9]{40}$/;
const TRON = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const BTC = /^(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function a(
  symbol: string, network: string, decimals: number, minConf: number,
  label: string, addressRegex: RegExp,
): CryptoAsset {
  return { symbol, network, decimals, minConf, label, addressRegex, enabled: true };
}

export const CRYPTO_ASSETS: readonly CryptoAsset[] = [
  // Tron
  a('USDT', 'tron', 6, 20, 'USDT (Tron)', TRON),
  a('USDC', 'tron', 6, 20, 'USDC (Tron)', TRON),
  a('TRX', 'tron', 6, 20, 'TRX (Tron)', TRON),
  // Ethereum
  a('ETH', 'ethereum', 18, 12, 'ETH (Ethereum)', EVM),
  a('USDT', 'ethereum', 6, 12, 'USDT (Ethereum)', EVM),
  a('USDC', 'ethereum', 6, 12, 'USDC (Ethereum)', EVM),
  // BSC
  a('BNB', 'bsc', 18, 15, 'BNB (BSC)', EVM),
  a('USDT', 'bsc', 18, 15, 'USDT (BSC)', EVM),
  a('USDC', 'bsc', 18, 15, 'USDC (BSC)', EVM),
  // Polygon
  a('POL', 'polygon', 18, 32, 'POL (Polygon)', EVM),
  a('USDT', 'polygon', 6, 32, 'USDT (Polygon)', EVM),
  a('USDC', 'polygon', 6, 32, 'USDC (Polygon)', EVM),
  // Solana
  a('SOL', 'solana', 9, 32, 'SOL (Solana)', SOL),
  a('USDT', 'solana', 6, 32, 'USDT (Solana)', SOL),
  a('USDC', 'solana', 6, 32, 'USDC (Solana)', SOL),
  // Bitcoin
  a('BTC', 'bitcoin', 8, 3, 'Bitcoin', BTC),
  // Arbitrum
  a('ETH', 'arbitrum', 18, 20, 'ETH (Arbitrum)', EVM),
  a('USDT', 'arbitrum', 6, 20, 'USDT (Arbitrum)', EVM),
  a('USDC', 'arbitrum', 6, 20, 'USDC (Arbitrum)', EVM),
  // Base
  a('ETH', 'base', 18, 20, 'ETH (Base)', EVM),
  a('USDC', 'base', 6, 20, 'USDC (Base)', EVM),
  // Optimism
  a('ETH', 'optimism', 18, 20, 'ETH (Optimism)', EVM),
  a('USDT', 'optimism', 6, 20, 'USDT (Optimism)', EVM),
  a('USDC', 'optimism', 6, 20, 'USDC (Optimism)', EVM),
  // Avalanche
  a('AVAX', 'avalanche', 18, 15, 'AVAX (Avalanche)', EVM),
  a('USDT', 'avalanche', 6, 15, 'USDT (Avalanche)', EVM),
  a('USDC', 'avalanche', 6, 15, 'USDC (Avalanche)', EVM),
] as const;

export function listAssets(): CryptoAsset[] {
  return CRYPTO_ASSETS.filter((x) => x.enabled);
}

export function getAsset(symbol: string, network: string): CryptoAsset | undefined {
  return CRYPTO_ASSETS.find((x) => x.symbol === symbol && x.network === network && x.enabled);
}

/** Converte string humana (ex "1.5") para unidades-base bigint. Trunca casas excedentes. */
export function toBaseUnits(human: string, asset: CryptoAsset): bigint {
  if (!/^\d+(\.\d+)?$/.test(human.trim())) {
    throw new Error(`valor inválido: ${human}`);
  }
  const [intPart, fracPartRaw = ''] = human.trim().split('.');
  const frac = fracPartRaw.slice(0, asset.decimals).padEnd(asset.decimals, '0');
  return BigInt(intPart) * 10n ** BigInt(asset.decimals) + BigInt(frac || '0');
}

/** Converte unidades-base bigint para string humana, sem zeros à direita. */
export function fromBaseUnits(base: bigint, asset: CryptoAsset): string {
  if (base < 0n) throw new Error('valor negativo');
  const factor = 10n ** BigInt(asset.decimals);
  const intPart = base / factor;
  const fracPart = base % factor;
  if (fracPart === 0n) return intPart.toString();
  const frac = fracPart.toString().padStart(asset.decimals, '0').replace(/0+$/, '');
  return `${intPart}.${frac}`;
}

export function validateAddress(address: string, asset: CryptoAsset): boolean {
  return asset.addressRegex.test(address.trim());
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/lib/crypto/assets.test.ts`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/lib/crypto/assets.ts src/lib/crypto/assets.test.ts
git commit -m "feat(crypto): registry de ativos + conversão de unidades-base"
```

---

### Task 2: Validação de endereço por rede

**Files:**
- Test: `src/lib/crypto/assets.test.ts` (append)

- [ ] **Step 1: Adicionar testes de validação**

```ts
// append em src/lib/crypto/assets.test.ts
import { validateAddress } from '@/lib/crypto/assets';

describe('validateAddress', () => {
  it('aceita endereço Tron válido', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(validateAddress('TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', a)).toBe(true);
  });
  it('rejeita endereço EVM numa carteira Tron (erro de rede)', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(validateAddress('0x52908400098527886E0F7030069857D2E4169EE7', a)).toBe(false);
  });
  it('aceita endereço EVM válido na Polygon', () => {
    const a = getAsset('USDT', 'polygon')!;
    expect(validateAddress('0x52908400098527886E0F7030069857D2E4169EE7', a)).toBe(true);
  });
  it('aceita BTC bech32 e legacy', () => {
    const a = getAsset('BTC', 'bitcoin')!;
    expect(validateAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', a)).toBe(true);
    expect(validateAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', a)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver passar** (já implementado na Task 1)

Run: `pnpm test src/lib/crypto/assets.test.ts`
Expected: PASS. Se algum regex falhar num endereço válido, ajustar o regex correspondente em `assets.ts` até passar.

- [ ] **Step 3: Commit**

```bash
git add src/lib/crypto/assets.test.ts
git commit -m "test(crypto): validação de endereço por rede"
```

---

## Phase 2 — Schema & Migration

### Task 3: Tabelas cripto + migration

**Files:**
- Create: `src/db/schema/crypto.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Criar o schema**

```ts
// src/db/schema/crypto.ts
import { pgTable, uuid, bigint, text, integer, timestamp, pgEnum, index, unique, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const cryptoDirecao = pgEnum('crypto_direcao', ['deposit', 'withdraw', 'convert_in', 'convert_out']);
export const cryptoEstado = pgEnum('crypto_estado', ['pending', 'confirming', 'completed', 'failed', 'expired']);
export const cryptoLedgerCategoria = pgEnum('crypto_ledger_categoria', ['bruto', 'taxa', 'conversao', 'estorno']);

export const cryptoWallets = pgTable('crypto_wallets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  asset: text('asset').notNull(),
  network: text('network').notNull(),
  saldoBaseUnits: bigint('saldo_base_units', { mode: 'bigint' }).notNull().default(0n),
  saldoPendingBaseUnits: bigint('saldo_pending_base_units', { mode: 'bigint' }).notNull().default(0n),
  depositAddress: text('deposit_address'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uq: unique('crypto_wallet_user_asset_network').on(t.userId, t.asset, t.network),
  saldoNonNeg: check('crypto_saldo_non_negative', sql`${t.saldoBaseUnits} >= 0`),
  pendingNonNeg: check('crypto_pending_non_negative', sql`${t.saldoPendingBaseUnits} >= 0`),
}));

export const cryptoTransactions = pgTable('crypto_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletId: uuid('wallet_id').notNull().references(() => cryptoWallets.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  direcao: cryptoDirecao('direcao').notNull(),
  estado: cryptoEstado('estado').notNull(),
  amountBaseUnits: bigint('amount_base_units', { mode: 'bigint' }).notNull(),
  feeBaseUnits: bigint('fee_base_units', { mode: 'bigint' }).notNull().default(0n),
  custoBspayBaseUnits: bigint('custo_bspay_base_units', { mode: 'bigint' }).notNull().default(0n),
  asset: text('asset').notNull(),
  network: text('network').notNull(),
  address: text('address'),
  txHash: text('tx_hash'),
  bspayRef: text('bspay_ref'),
  externalId: text('external_id'),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  confirmations: integer('confirmations').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('crypto_tx_user_idx').on(t.userId, t.createdAt),
  byWallet: index('crypto_tx_wallet_idx').on(t.walletId),
}));

export const cryptoLedgerEntries = pgTable('crypto_ledger_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletId: uuid('wallet_id').notNull().references(() => cryptoWallets.id),
  cryptoTransacaoId: uuid('crypto_transacao_id').notNull().references(() => cryptoTransactions.id),
  categoria: cryptoLedgerCategoria('categoria').notNull(),
  valorBaseUnits: bigint('valor_base_units', { mode: 'bigint' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWallet: index('crypto_ledger_wallet_idx').on(t.walletId),
  byTx: index('crypto_ledger_tx_idx').on(t.cryptoTransacaoId),
}));

export type CryptoWallet = typeof cryptoWallets.$inferSelect;
export type CryptoTransaction = typeof cryptoTransactions.$inferSelect;
export type CryptoLedgerEntry = typeof cryptoLedgerEntries.$inferSelect;
```

> **Nota:** `bigint` em `mode: 'bigint'` (não `'number'`) — cripto excede `MAX_SAFE_INTEGER` (ETH 18 casas). Todos os valores cripto são `bigint` ponta a ponta.

- [ ] **Step 2: Exportar no index**

```ts
// src/db/schema/index.ts — adicionar ao final
export * from './crypto';
```

- [ ] **Step 3: Gerar a migration**

Run: `pnpm db:generate`
Expected: novo arquivo em `migrations/` criando as 3 tabelas e 3 enums. Inspecionar o SQL gerado (deve conter `CREATE TABLE "crypto_wallets"`, `crypto_transactions`, `crypto_ledger_entries`).

- [ ] **Step 4: Aplicar no banco de teste (sanity)**

Run: `pnpm test src/lib/crypto/assets.test.ts` (qualquer teste que toque `ensureMigrated` aplica a migration; ou rode um teste do crypto-ledger na próxima task). Para validar agora, rode `pnpm db:migrate` se houver banco local.
Expected: sem erro de SQL.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/crypto.ts src/db/schema/index.ts migrations/
git commit -m "feat(crypto): schema de carteiras, transações e ledger cripto"
```

---

### Task 4: Registrar tabelas no harness de teste + factory

**Files:**
- Modify: `src/test/db.ts:27-34`
- Modify: `src/test/factories.ts`

- [ ] **Step 1: Adicionar tabelas cripto ao truncateAll**

Em `src/test/db.ts`, no `TRUNCATE TABLE`, adicionar as 3 tabelas cripto antes de `users` (ordem CASCADE resolve FKs, mas listar explicitamente):

```ts
  await testDb.execute(sql`
    TRUNCATE TABLE
      audit_log, webhook_eventos,
      crypto_ledger_entries, crypto_transactions, crypto_wallets,
      ledger_entries, transacoes,
      contatos, tickets, notificacoes, security_keys, contas, users,
      user_fees, fee_config,
      api_nonces, api_tokens, api_apps
    RESTART IDENTITY CASCADE;
  `);
```

- [ ] **Step 2: Adicionar factory de carteira cripto**

```ts
// src/test/factories.ts — adicionar ao final
import { cryptoWallets } from '@/db/schema';

export async function createCryptoWallet(userId: string, overrides: Partial<{
  asset: string; network: string; saldo: bigint; pending: bigint; depositAddress: string;
}> = {}) {
  const [w] = await testDb.insert(cryptoWallets).values({
    userId,
    asset: overrides.asset ?? 'USDT',
    network: overrides.network ?? 'tron',
    saldoBaseUnits: overrides.saldo ?? 0n,
    saldoPendingBaseUnits: overrides.pending ?? 0n,
    depositAddress: overrides.depositAddress ?? null,
  }).returning();
  return w;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/test/db.ts src/test/factories.ts
git commit -m "test(crypto): harness truncate + factory de carteira"
```

---

## Phase 3 — Crypto Ledger (TDD, espelha ledger.ts)

### Task 5: creditDeposit (confirmação de depósito)

**Files:**
- Create: `src/services/crypto-ledger.ts`
- Test: `src/services/crypto-ledger.test.ts`

- [ ] **Step 1: Escrever testes falhando**

```ts
// src/services/crypto-ledger.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser, createCryptoWallet } from '@/test/factories';
import { creditDeposit, getCryptoSaldo } from '@/services/crypto-ledger';
import { cryptoTransactions, cryptoLedgerEntries } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('creditDeposit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita líquido (bruto - taxa) ao saldo disponível e grava ledger', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron' });
    await creditDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-1',
      amountBaseUnits: 100_000_000n, feeBaseUnits: 500_000n, custoBspayBaseUnits: 100_000n,
      asset: 'USDT', network: 'tron', bspayRef: 'bsp-1', address: 'Taddr', txHash: '0xabc',
    });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_500_000n);
    const txs = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.walletId, w.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('completed');
    expect(txs[0].direcao).toBe('deposit');
    const entries = await testDb.select().from(cryptoLedgerEntries).where(eq(cryptoLedgerEntries.cryptoTransacaoId, txs[0].id));
    expect(entries.reduce((s, e) => s + e.valorBaseUnits, 0n)).toBe(99_500_000n);
  });

  it('é idempotente no mesmo idempotencyKey (não credita 2x)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    const args = {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-dup',
      amountBaseUnits: 100_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', bspayRef: 'bsp-2',
    };
    await creditDeposit(testDb, args);
    await creditDeposit(testDb, args);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });

  it('rejeita taxa maior que o valor bruto', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    await expect(creditDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-bad',
      amountBaseUnits: 100n, feeBaseUnits: 200n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron',
    })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: FAIL — módulo não encontrado.

- [ ] **Step 3: Implementar creditDeposit + getCryptoSaldo**

```ts
// src/services/crypto-ledger.ts
import { eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cryptoWallets, cryptoTransactions, cryptoLedgerEntries } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

export async function getCryptoSaldo(db: AnyDb, walletId: string): Promise<bigint> {
  const [w] = await db.select({ s: cryptoWallets.saldoBaseUnits }).from(cryptoWallets).where(eq(cryptoWallets.id, walletId));
  return w?.s ?? 0n;
}

export interface CreditDepositArgs {
  walletId: string; userId: string; idempotencyKey: string;
  amountBaseUnits: bigint; feeBaseUnits: bigint; custoBspayBaseUnits: bigint;
  asset: string; network: string;
  bspayRef?: string; address?: string; txHash?: string;
}

/** Credita líquido (bruto - taxa) ao saldo. Idempotente via unique(idempotencyKey). */
export async function creditDeposit(db: AnyDb, args: CreditDepositArgs): Promise<{ created: boolean }> {
  if (args.amountBaseUnits < 0n || args.feeBaseUnits < 0n || args.custoBspayBaseUnits < 0n) {
    throw new DomainError('valores de depósito não podem ser negativos', 'INVALID_AMOUNT');
  }
  const liquido = args.amountBaseUnits - args.feeBaseUnits;
  if (liquido < 0n) throw new DomainError('taxa não pode exceder o valor bruto', 'INVALID_AMOUNT');
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(cryptoTransactions).values({
      walletId: args.walletId, userId: args.userId, direcao: 'deposit', estado: 'completed',
      amountBaseUnits: args.amountBaseUnits, feeBaseUnits: args.feeBaseUnits,
      custoBspayBaseUnits: args.custoBspayBaseUnits, asset: args.asset, network: args.network,
      address: args.address, txHash: args.txHash, bspayRef: args.bspayRef,
      idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey }).returning();

    if (inserted.length === 0) return { created: false };
    const txRow = inserted[0];

    await tx.insert(cryptoLedgerEntries).values([
      { walletId: args.walletId, cryptoTransacaoId: txRow.id, categoria: 'bruto', valorBaseUnits: args.amountBaseUnits },
      { walletId: args.walletId, cryptoTransacaoId: txRow.id, categoria: 'taxa', valorBaseUnits: -args.feeBaseUnits },
    ]);

    await tx.update(cryptoWallets)
      .set({ saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${liquido}`, updatedAt: new Date() })
      .where(eq(cryptoWallets.id, args.walletId));

    return { created: true };
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-ledger.ts src/services/crypto-ledger.test.ts
git commit -m "feat(crypto): creditDeposit idempotente no ledger cripto"
```

---

### Task 6: debitWithdraw + reverseWithdraw + completeWithdraw

**Files:**
- Modify: `src/services/crypto-ledger.ts`
- Test: `src/services/crypto-ledger.test.ts` (append)

- [ ] **Step 1: Escrever testes falhando**

```ts
// append em src/services/crypto-ledger.test.ts
import { debitWithdraw, reverseWithdraw, completeWithdraw } from '@/services/crypto-ledger';
import { InsufficientFundsError } from '@/lib/errors';

describe('debitWithdraw', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debita valor + taxa atomicamente e cria tx pending', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId, duplicate } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-1',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 1_000_000n, custoBspayBaseUnits: 500_000n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    expect(duplicate).toBe(false);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(49_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('pending');
    expect(txr.direcao).toBe('withdraw');
  });

  it('rejeita overdraft sem alterar saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 10_000_000n });
    await expect(debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-2',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    })).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(10_000_000n);
  });

  it('é idempotente: 2º submit retorna duplicate sem debitar de novo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const args = {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-dup',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    };
    await debitWithdraw(testDb, args);
    const second = await debitWithdraw(testDb, args);
    expect(second.duplicate).toBe(true);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(50_000_000n);
  });

  it('reverseWithdraw devolve saldo e marca failed', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-rev',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 1_000_000n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    const r = await reverseWithdraw(testDb, transacaoId);
    expect(r.reversed).toBe(true);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('failed');
  });

  it('completeWithdraw marca completed e grava txHash sem mexer no saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-done',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    await completeWithdraw(testDb, transacaoId, '0xhash', 'bsp-wd');
    expect(await getCryptoSaldo(testDb, w.id)).toBe(50_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('completed');
    expect(txr.txHash).toBe('0xhash');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: FAIL — `debitWithdraw` etc. não existem.

- [ ] **Step 3: Implementar (espelha debitCashOut/reverseCashOut/completeCashOut)**

```ts
// append em src/services/crypto-ledger.ts
import { and, gte } from 'drizzle-orm';
import { InsufficientFundsError } from '@/lib/errors';

export interface DebitWithdrawArgs {
  walletId: string; userId: string; idempotencyKey: string;
  amountBaseUnits: bigint; feeBaseUnits: bigint; custoBspayBaseUnits: bigint;
  asset: string; network: string; address: string; externalId?: string;
}

/** Débito atômico de saque. Insert-first (idempotência explícita) → update condicional saldo>=total. */
export async function debitWithdraw(db: DB, args: DebitWithdrawArgs): Promise<{ transacaoId: string; duplicate: boolean }> {
  if (args.amountBaseUnits <= 0n || args.feeBaseUnits < 0n) {
    throw new DomainError('valores de saque inválidos', 'INVALID_AMOUNT');
  }
  const total = args.amountBaseUnits + args.feeBaseUnits;
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(cryptoTransactions).values({
      walletId: args.walletId, userId: args.userId, direcao: 'withdraw', estado: 'pending',
      amountBaseUnits: args.amountBaseUnits, feeBaseUnits: args.feeBaseUnits,
      custoBspayBaseUnits: args.custoBspayBaseUnits, asset: args.asset, network: args.network,
      address: args.address, externalId: args.externalId, idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey }).returning();

    if (inserted.length === 0) {
      const [existing] = await tx.select({ id: cryptoTransactions.id })
        .from(cryptoTransactions).where(eq(cryptoTransactions.idempotencyKey, args.idempotencyKey));
      return { transacaoId: existing.id, duplicate: true };
    }
    const txRow = inserted[0];

    const updated = await tx.update(cryptoWallets)
      .set({ saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} - ${total}`, updatedAt: new Date() })
      .where(and(eq(cryptoWallets.id, args.walletId), gte(cryptoWallets.saldoBaseUnits, total)))
      .returning({ id: cryptoWallets.id });
    if (updated.length === 0) throw new InsufficientFundsError();

    await tx.insert(cryptoLedgerEntries).values([
      { walletId: args.walletId, cryptoTransacaoId: txRow.id, categoria: 'bruto', valorBaseUnits: -args.amountBaseUnits },
      { walletId: args.walletId, cryptoTransacaoId: txRow.id, categoria: 'taxa', valorBaseUnits: -args.feeBaseUnits },
    ]);

    return { transacaoId: txRow.id, duplicate: false };
  });
}

/** Estorna saque 'pending': devolve valor+taxa e marca 'failed'. Idempotente. */
export async function reverseWithdraw(db: AnyDb, transacaoId: string): Promise<{ reversed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(cryptoTransactions).set({ estado: 'failed' })
      .where(and(eq(cryptoTransactions.id, transacaoId), eq(cryptoTransactions.estado, 'pending')))
      .returning();
    if (moved.length === 0) return { reversed: false };
    const t = moved[0];
    const total = t.amountBaseUnits + t.feeBaseUnits;
    await tx.insert(cryptoLedgerEntries).values({
      walletId: t.walletId, cryptoTransacaoId: t.id, categoria: 'estorno', valorBaseUnits: total,
    });
    await tx.update(cryptoWallets)
      .set({ saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${total}`, updatedAt: new Date() })
      .where(eq(cryptoWallets.id, t.walletId));
    return { reversed: true };
  });
}

/** Confirma saque: 'pending' -> 'completed', grava txHash/bspayRef. Não altera saldo (já debitado). */
export async function completeWithdraw(db: AnyDb, transacaoId: string, txHash: string, bspayRef: string): Promise<{ completed: boolean }> {
  const moved = await db.update(cryptoTransactions)
    .set({ estado: 'completed', txHash, bspayRef })
    .where(and(eq(cryptoTransactions.id, transacaoId), eq(cryptoTransactions.estado, 'pending')))
    .returning();
  return { completed: moved.length > 0 };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-ledger.ts src/services/crypto-ledger.test.ts
git commit -m "feat(crypto): debit/reverse/complete de saque cripto"
```

---

### Task 7: applyConversion (cross-wallet atômico) + creditPendingDeposit

**Files:**
- Modify: `src/services/crypto-ledger.ts`
- Test: `src/services/crypto-ledger.test.ts` (append)

- [ ] **Step 1: Escrever testes falhando**

```ts
// append em src/services/crypto-ledger.test.ts
import { applyConversion, creditPendingDeposit, confirmPendingDeposit } from '@/services/crypto-ledger';
import { contas } from '@/db/schema';

describe('applyConversion', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cripto->BRL: debita carteira cripto e credita saldo BRL em contas', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n }); // 100 USDT
    await applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-1',
      from: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl', amountCents: 52000 }, // R$520
      feeBaseUnits: 0n,
    });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBe(52000);
  });

  it('BRL->cripto: debita contas e credita carteira cripto', async () => {
    const { user } = await createUser({ saldo: 52000 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 0n });
    await applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-2',
      from: { kind: 'brl', amountCents: 52000 },
      to: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      feeBaseUnits: 0n,
    });
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBe(0);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });

  it('é idempotente no mesmo idempotencyKey', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const args = {
      userId: user.id, idempotencyKey: 'cv-dup',
      from: { kind: 'crypto' as const, walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl' as const, amountCents: 52000 },
      feeBaseUnits: 0n,
    };
    await applyConversion(testDb, args);
    await applyConversion(testDb, args);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);
  });

  it('rejeita conversão cripto->BRL sem saldo cripto suficiente', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { saldo: 10_000_000n });
    await expect(applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-bad',
      from: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl', amountCents: 52000 }, feeBaseUnits: 0n,
    })).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(10_000_000n);
  });
});

describe('depósito pendente (confirmações on-chain)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creditPendingDeposit soma em saldoPending; confirmPendingDeposit move p/ disponível', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    await creditPendingDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'pd-1',
      amountBaseUnits: 100_000_000n, asset: 'USDT', network: 'tron', bspayRef: 'bsp-pd', confirmations: 2,
    });
    let [wr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.walletId, w.id));
    expect(wr.estado).toBe('confirming');
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);

    await confirmPendingDeposit(testDb, { idempotencyKey: 'pd-1', feeBaseUnits: 500_000n });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_500_000n);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: FAIL — funções inexistentes.

- [ ] **Step 3: Implementar applyConversion + pending deposit**

```ts
// append em src/services/crypto-ledger.ts
import { contas } from '@/db/schema';

type ConvLeg =
  | { kind: 'crypto'; walletId: string; asset: string; network: string; amountBaseUnits: bigint }
  | { kind: 'brl'; amountCents: number };

export interface ApplyConversionArgs {
  userId: string; idempotencyKey: string; from: ConvLeg; to: ConvLeg; feeBaseUnits: bigint;
  bspayRef?: string;
}

/** Conversão atômica cross-wallet. Debita a perna `from` e credita a perna `to` numa transação.
 *  Idempotência: usa uma crypto_transactions (convert_out p/ a perna cripto de saída, ou convert_in
 *  p/ a de entrada) como âncora do idempotencyKey. Se a perna cripto não existir (BRL->BRL não ocorre),
 *  ancora na perna cripto presente. */
export async function applyConversion(db: DB, args: ApplyConversionArgs): Promise<{ applied: boolean }> {
  const cryptoLeg = args.from.kind === 'crypto' ? args.from : args.to.kind === 'crypto' ? args.to : null;
  if (!cryptoLeg) throw new DomainError('conversão exige ao menos uma perna cripto', 'INVALID_CONVERSION');

  return db.transaction(async (tx) => {
    // âncora idempotente: tx cripto. direcao convert_out se a perna cripto é a origem, senão convert_in.
    const direcao = args.from.kind === 'crypto' ? 'convert_out' : 'convert_in';
    const cl = cryptoLeg as Extract<ConvLeg, { kind: 'crypto' }>;
    const inserted = await tx.insert(cryptoTransactions).values({
      walletId: cl.walletId, userId: args.userId, direcao, estado: 'completed',
      amountBaseUnits: cl.amountBaseUnits, feeBaseUnits: args.feeBaseUnits,
      asset: cl.asset, network: cl.network, bspayRef: args.bspayRef,
      idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey }).returning();
    if (inserted.length === 0) return { applied: false };
    const txRow = inserted[0];

    // debitar from
    if (args.from.kind === 'crypto') {
      const updated = await tx.update(cryptoWallets)
        .set({ saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} - ${args.from.amountBaseUnits}`, updatedAt: new Date() })
        .where(and(eq(cryptoWallets.id, args.from.walletId), gte(cryptoWallets.saldoBaseUnits, args.from.amountBaseUnits)))
        .returning({ id: cryptoWallets.id });
      if (updated.length === 0) throw new InsufficientFundsError();
      await tx.insert(cryptoLedgerEntries).values({
        walletId: args.from.walletId, cryptoTransacaoId: txRow.id, categoria: 'conversao', valorBaseUnits: -args.from.amountBaseUnits,
      });
    } else {
      const updated = await tx.update(contas)
        .set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${args.from.amountCents}`, updatedAt: new Date() })
        .where(and(eq(contas.userId, args.userId), gte(contas.saldoDisponivelCents, args.from.amountCents)))
        .returning({ id: contas.id });
      if (updated.length === 0) throw new InsufficientFundsError();
    }

    // creditar to
    if (args.to.kind === 'crypto') {
      const credit = args.to.amountBaseUnits - args.feeBaseUnits;
      if (credit < 0n) throw new DomainError('taxa excede o valor convertido', 'INVALID_AMOUNT');
      await tx.update(cryptoWallets)
        .set({ saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${credit}`, updatedAt: new Date() })
        .where(eq(cryptoWallets.id, args.to.walletId));
      await tx.insert(cryptoLedgerEntries).values({
        walletId: args.to.walletId, cryptoTransacaoId: txRow.id, categoria: 'conversao', valorBaseUnits: credit,
      });
    } else {
      await tx.update(contas)
        .set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${args.to.amountCents}`, updatedAt: new Date() })
        .where(eq(contas.userId, args.userId));
    }

    return { applied: true };
  });
}

export interface CreditPendingArgs {
  walletId: string; userId: string; idempotencyKey: string;
  amountBaseUnits: bigint; asset: string; network: string;
  bspayRef?: string; address?: string; txHash?: string; confirmations: number;
}

/** Depósito detectado mas ainda confirmando on-chain: soma em saldoPending, estado 'confirming'. */
export async function creditPendingDeposit(db: DB, args: CreditPendingArgs): Promise<{ created: boolean }> {
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(cryptoTransactions).values({
      walletId: args.walletId, userId: args.userId, direcao: 'deposit', estado: 'confirming',
      amountBaseUnits: args.amountBaseUnits, asset: args.asset, network: args.network,
      address: args.address, txHash: args.txHash, bspayRef: args.bspayRef,
      confirmations: args.confirmations, idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey }).returning();
    if (inserted.length === 0) return { created: false };
    await tx.update(cryptoWallets)
      .set({ saldoPendingBaseUnits: sql`${cryptoWallets.saldoPendingBaseUnits} + ${args.amountBaseUnits}`, updatedAt: new Date() })
      .where(eq(cryptoWallets.id, args.walletId));
    return { created: true };
  });
}

/** Confirma depósito pendente: move de saldoPending p/ saldo disponível (líquido de taxa), estado 'completed'. */
export async function confirmPendingDeposit(db: DB, { idempotencyKey, feeBaseUnits }: { idempotencyKey: string; feeBaseUnits: bigint }): Promise<{ confirmed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(cryptoTransactions)
      .set({ estado: 'completed', feeBaseUnits })
      .where(and(eq(cryptoTransactions.idempotencyKey, idempotencyKey), eq(cryptoTransactions.estado, 'confirming')))
      .returning();
    if (moved.length === 0) return { confirmed: false };
    const t = moved[0];
    const liquido = t.amountBaseUnits - feeBaseUnits;
    if (liquido < 0n) throw new DomainError('taxa excede o depósito', 'INVALID_AMOUNT');
    await tx.insert(cryptoLedgerEntries).values([
      { walletId: t.walletId, cryptoTransacaoId: t.id, categoria: 'bruto', valorBaseUnits: t.amountBaseUnits },
      { walletId: t.walletId, cryptoTransacaoId: t.id, categoria: 'taxa', valorBaseUnits: -feeBaseUnits },
    ]);
    await tx.update(cryptoWallets).set({
      saldoPendingBaseUnits: sql`${cryptoWallets.saldoPendingBaseUnits} - ${t.amountBaseUnits}`,
      saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${liquido}`,
      updatedAt: new Date(),
    }).where(eq(cryptoWallets.id, t.walletId));
    return { confirmed: true };
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-ledger.test.ts`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-ledger.ts src/services/crypto-ledger.test.ts
git commit -m "feat(crypto): conversão atômica cross-wallet + depósito com confirmações"
```

---

## Phase 4 — Taxas (markup de revenda)

### Task 8: Config + cálculo de taxa cripto

**Files:**
- Create: `src/domain/crypto/crypto-fee-config.ts`
- Modify: `src/services/fee.ts`
- Test: `src/services/fee.test.ts` (append) — verificar primeiro o padrão existente do arquivo.

- [ ] **Step 1: Definir defaults/tipos**

```ts
// src/domain/crypto/crypto-fee-config.ts
export interface CryptoFeeSchedule { percentBps: number; fixedBaseUnits: bigint; }
export interface CryptoFeeConfig {
  deposit: CryptoFeeSchedule;
  withdraw: CryptoFeeSchedule;
  convert: CryptoFeeSchedule;
}

// Defaults: 1% no depósito, 1% no saque, 1.5% na conversão; sem fixo (fixo depende do ativo).
export const DEFAULT_CRYPTO_FEE_CONFIG: CryptoFeeConfig = {
  deposit: { percentBps: 100, fixedBaseUnits: 0n },
  withdraw: { percentBps: 100, fixedBaseUnits: 0n },
  convert: { percentBps: 150, fixedBaseUnits: 0n },
};
```

- [ ] **Step 2: Escrever teste falhando**

```ts
// append em src/services/fee.test.ts
import { computeCryptoFee } from '@/services/fee';
import { DEFAULT_CRYPTO_FEE_CONFIG } from '@/domain/crypto/crypto-fee-config';

describe('computeCryptoFee', () => {
  it('aplica percentual em bps sobre unidades-base', () => {
    // 1% de 100_000_000 = 1_000_000
    expect(computeCryptoFee(100_000_000n, DEFAULT_CRYPTO_FEE_CONFIG.deposit)).toBe(1_000_000n);
  });
  it('soma taxa fixa quando presente', () => {
    expect(computeCryptoFee(100_000_000n, { percentBps: 100, fixedBaseUnits: 50_000n })).toBe(1_050_000n);
  });
  it('arredonda para baixo (trunca) o componente percentual', () => {
    expect(computeCryptoFee(99n, { percentBps: 100, fixedBaseUnits: 0n })).toBe(0n); // 0.99 -> 0
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `pnpm test src/services/fee.test.ts`
Expected: FAIL — `computeCryptoFee` não existe.

- [ ] **Step 4: Implementar**

```ts
// append em src/services/fee.ts
import type { CryptoFeeSchedule } from '@/domain/crypto/crypto-fee-config';

/** Taxa = floor(amount * percentBps / 10000) + fixedBaseUnits. Tudo em unidades-base bigint. */
export function computeCryptoFee(amountBaseUnits: bigint, schedule: CryptoFeeSchedule): bigint {
  const pct = (amountBaseUnits * BigInt(schedule.percentBps)) / 10000n;
  return pct + schedule.fixedBaseUnits;
}
```

> **Nota de escopo v1:** taxa cripto usa `DEFAULT_CRYPTO_FEE_CONFIG` (global). Override por usuário e persistência em tabela ficam para fase 2 — `resolveCryptoFeeConfig(db, userId)` retorna o default por enquanto. Adicionar este wrapper:

```ts
// append em src/services/fee.ts
import { DEFAULT_CRYPTO_FEE_CONFIG, type CryptoFeeConfig } from '@/domain/crypto/crypto-fee-config';
export async function resolveCryptoFeeConfig(_db: AnyDb, _userId: string): Promise<CryptoFeeConfig> {
  return DEFAULT_CRYPTO_FEE_CONFIG;
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `pnpm test src/services/fee.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/crypto/crypto-fee-config.ts src/services/fee.ts src/services/fee.test.ts
git commit -m "feat(crypto): cálculo de taxa de revenda em unidades-base"
```

---

## Phase 5 — Cliente BSPay

### Task 9: Estender interface + mock cripto

**Files:**
- Modify: `src/lib/bspay/types.ts`
- Modify: `src/lib/bspay/mock.ts`

- [ ] **Step 1: Estender a interface BspayClient**

```ts
// append em src/lib/bspay/types.ts
export interface CryptoDepositResult { bspayRef: string; depositAddress: string; expiresAt: string | null; }
export interface StaticWalletResult { depositAddress: string; }
export interface SendCryptoResult { bspayRef: string; status: 'accepted' | 'pending' | 'rejected'; }
export interface ConversionRateResult { rate: string; estimatedAmount: string; }
export interface ConversionSimulateResult { fromAmount: string; toAmount: string; rate: string; spread: string; fee: string; expiresAt: string; }
export interface ConversionExecuteResult { conversionId: string; amountTo: string; rate: string; fee: string; }
```

E adicionar ao `interface BspayClient` (no mesmo arquivo, dentro do bloco existente):

```ts
  // cripto — valores em string decimal humana (a BSPay opera em unidades humanas na API)
  createCryptoDeposit(input: { asset: string; network: string; externalId: string }): Promise<CryptoDepositResult>;
  createStaticWallet(input: { asset: string; network: string }): Promise<StaticWalletResult>;
  sendCrypto(input: { asset: string; network: string; address: string; amount: string; externalId: string }): Promise<SendCryptoResult>;
  getConversionRate(input: { base: string; dest: string; amount: string }): Promise<ConversionRateResult>;
  simulateConversion(input: { base: string; dest: string; amount: string }): Promise<ConversionSimulateResult>;
  executeConversion(input: { base: string; dest: string; amount: string; externalId: string }): Promise<ConversionExecuteResult>;
```

- [ ] **Step 2: Implementar no mock (determinístico)**

Ler `src/lib/bspay/mock.ts` para o estilo. Adicionar ao objeto retornado:

```ts
// dentro do mock client em src/lib/bspay/mock.ts
    async createCryptoDeposit({ asset, network, externalId }) {
      return { bspayRef: `mock-dep-${externalId}`, depositAddress: mockAddress(asset, network), expiresAt: null };
    },
    async createStaticWallet({ asset, network }) {
      return { depositAddress: mockAddress(asset, network) };
    },
    async sendCrypto({ externalId }) {
      return { bspayRef: `mock-send-${externalId}`, status: 'accepted' as const };
    },
    async getConversionRate({ amount }) {
      return { rate: '5.20', estimatedAmount: (Number(amount) * 5.2).toFixed(2) };
    },
    async simulateConversion({ amount }) {
      const to = (Number(amount) * 5.2).toFixed(2);
      return { fromAmount: amount, toAmount: to, rate: '5.20', spread: '0.01', fee: '0.50', expiresAt: new Date(Date.now() + 30_000).toISOString() };
    },
    async executeConversion({ amount, externalId }) {
      return { conversionId: `mock-cv-${externalId}`, amountTo: (Number(amount) * 5.2).toFixed(2), rate: '5.20', fee: '0.50' };
    },
```

E o helper no topo do arquivo (após imports):

```ts
function mockAddress(asset: string, network: string): string {
  if (network === 'tron') return 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr';
  if (network === 'bitcoin') return 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
  return '0x52908400098527886E0F7030069857D2E4169EE7';
}
```

- [ ] **Step 3: Rodar typecheck**

Run: `pnpm build` (ou `pnpm exec tsc --noEmit` se disponível)
Expected: sem erros de tipo (o mock satisfaz a interface estendida).

- [ ] **Step 4: Commit**

```bash
git add src/lib/bspay/types.ts src/lib/bspay/mock.ts
git commit -m "feat(crypto): interface BspayClient cripto + mock determinístico"
```

---

### Task 10: Implementar métodos cripto reais

**Files:**
- Modify: `src/lib/bspay/real.ts`
- Test: `src/lib/bspay/real.test.ts` (append) — espelhar o estilo de injeção de `fetchImpl` já usado no arquivo.

- [ ] **Step 1: Escrever teste falhando (HMAC + parsing)**

Ler `src/lib/bspay/real.test.ts` para o padrão de `fetchImpl` mockado e asserts de header. Adicionar:

```ts
// append em src/lib/bspay/real.test.ts
describe('createRealBspay — cripto', () => {
  it('sendCrypto assina com HMAC quando cashoutSigningKey presente', async () => {
    const calls: Array<{ url: string; init: any }> = [];
    const fetchImpl = (async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 't', expires_in: 3600 }), text: async () => '' } as any;
      }
      return { ok: true, status: 200, json: async () => ({ data: { transaction_id: 'tx1', status: 'pending' } }), text: async () => JSON.stringify({ data: { transaction_id: 'tx1', status: 'pending' } }) } as any;
    });
    const client = createRealBspay({ baseUrl: 'https://api.test/v2', clientId: 'id', clientSecret: 'secret', postbackUrl: 'https://cb', cashoutSigningKey: 'signkey', fetchImpl: fetchImpl as any });
    const r = await client.sendCrypto({ asset: 'USDT', network: 'tron', address: 'Tdest', amount: '10', externalId: 'ext1' });
    expect(r.bspayRef).toBe('tx1');
    const sendCall = calls.find((c) => c.url.endsWith('/transactions/cashout'))!;
    expect(sendCall.init.headers['X-Signature']).toBeTruthy();
    expect(sendCall.init.headers['X-Timestamp']).toBeTruthy();
    expect(sendCall.init.headers['X-Nonce']).toBeTruthy();
  });

  it('simulateConversion faz POST em /conversions/simulate e parseia campos', async () => {
    const fetchImpl = (async (url: any) => {
      if (String(url).endsWith('/oauth/token')) return { ok: true, status: 200, json: async () => ({ access_token: 't', expires_in: 3600 }), text: async () => '' } as any;
      return { ok: true, status: 200, json: async () => ({ data: { from_amount: '10', to_amount: '52', rate: '5.2', spread: '0.01', fee: '0.5', expires_at: '2026-06-17T00:00:30Z' } }), text: async () => '' } as any;
    });
    const client = createRealBspay({ baseUrl: 'https://api.test/v2', clientId: 'id', clientSecret: 'secret', postbackUrl: 'https://cb', fetchImpl: fetchImpl as any });
    const r = await client.simulateConversion({ base: 'USDT', dest: 'BRL', amount: '10' });
    expect(r.toAmount).toBe('52');
    expect(r.rate).toBe('5.2');
    expect(r.expiresAt).toBe('2026-06-17T00:00:30Z');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/lib/bspay/real.test.ts`
Expected: FAIL — métodos cripto inexistentes.

- [ ] **Step 3: Implementar métodos cripto no real client**

Em `src/lib/bspay/real.ts`, dentro do objeto `return { ... }` (após `getBalance`), adicionar. Reaproveitam `authedFetch`, `getToken`, `doFetch`, `signCashoutRequest`, `newNonce`:

```ts
    async createCryptoDeposit({ asset, network, externalId }) {
      const { status, json } = await authedFetch('/transactions/cashin', {
        currency: asset, chain: network, external_id: externalId, postback_url: cfg.postbackUrl,
      });
      if (status < 200 || status >= 300) throw new Error(`bspay: cashin cripto falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        bspayRef: String(data.transaction_id ?? ''),
        depositAddress: String(data.deposit_address ?? ''),
        expiresAt: data.expires_at ? String(data.expires_at) : null,
      };
    },

    async createStaticWallet({ asset, network }) {
      const { status, json } = await authedFetch('/transactions/wallet', { currency: asset, chain: network });
      if (status < 200 || status >= 300) throw new Error(`bspay: static wallet falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return { depositAddress: String(data.deposit_address ?? '') };
    },

    async sendCrypto({ asset, network, address, amount, externalId }) {
      const token = await getToken();
      const rawBody = JSON.stringify({ external_id: externalId, amount, currency: asset, network, key: address });
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1000);
        const nonce = newNonce();
        headers['X-Signature'] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers['X-Timestamp'] = String(timestamp);
        headers['X-Nonce'] = nonce;
      }
      const res = await doFetch(`${cfg.baseUrl}/transactions/cashout`, { method: 'POST', headers, body: rawBody });
      const text = await res.text();
      if (res.status !== 200 && res.status !== 202) throw new Error(`bspay: sendCrypto falhou (${res.status}): ${text.slice(0, 300)}`);
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as Record<string, unknown>;
      const statusRaw = String(data.status ?? '');
      const status = statusRaw === 'pending' ? 'pending' as const
        : statusRaw === 'paid' || statusRaw === 'confirmed' || statusRaw === 'completed' ? 'accepted' as const
        : statusRaw === '' ? 'pending' as const : 'rejected' as const;
      return { bspayRef: String(data.transaction_id ?? ''), status };
    },

    async getConversionRate({ base, dest, amount }) {
      const { status, json } = await authedFetch('/conversions/rate', { base_currency: base, destination_currency: dest, amount });
      if (status < 200 || status >= 300) throw new Error(`bspay: rate falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return { rate: String(data.rate ?? ''), estimatedAmount: String(data.estimated_amount ?? '') };
    },

    async simulateConversion({ base, dest, amount }) {
      const { status, json } = await authedFetch('/conversions/simulate', { base_currency: base, destination_currency: dest, amount });
      if (status < 200 || status >= 300) throw new Error(`bspay: simulate falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        fromAmount: String(data.from_amount ?? amount), toAmount: String(data.to_amount ?? ''),
        rate: String(data.rate ?? ''), spread: String(data.spread ?? '0'), fee: String(data.fee ?? '0'),
        expiresAt: String(data.expires_at ?? ''),
      };
    },

    async executeConversion({ base, dest, amount, externalId }) {
      const token = await getToken();
      const rawBody = JSON.stringify({ base_currency: base, destination_currency: dest, amount, external_id: externalId });
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1000);
        const nonce = newNonce();
        headers['X-Signature'] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers['X-Timestamp'] = String(timestamp);
        headers['X-Nonce'] = nonce;
      }
      const res = await doFetch(`${cfg.baseUrl}/conversions/new`, { method: 'POST', headers, body: rawBody });
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) throw new Error(`bspay: executeConversion falhou (${res.status}): ${text.slice(0, 300)}`);
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        conversionId: String(data.conversion_id ?? ''), amountTo: String(data.amount_to ?? ''),
        rate: String(data.rate ?? ''), fee: String(data.fee ?? '0'),
      };
    },
```

> **Validar na integração:** os nomes de campos (`deposit_address`, `chain`, `from_amount`, etc.) vêm do resumo da doc. Confirmar contra resposta real da BSPay/Postman antes do go-live; ajustar os `data.xxx` conforme necessário. Os testes usam o shape assumido — se a API real divergir, atualizar teste + parsing juntos.

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/lib/bspay/real.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/bspay/real.ts src/lib/bspay/real.test.ts
git commit -m "feat(crypto): métodos cripto no cliente BSPay real (deposit/send/convert)"
```

---

## Phase 6 — Serviço de carteira (orquestração)

### Task 11: getOrCreateWallet + requestDeposit

**Files:**
- Create: `src/services/crypto-wallet.ts`
- Test: `src/services/crypto-wallet.test.ts`

- [ ] **Step 1: Escrever testes falhando**

```ts
// src/services/crypto-wallet.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { getOrCreateWallet, requestDeposit } from '@/services/crypto-wallet';
import { createMockBspay } from '@/lib/bspay/mock';
import { cryptoWallets } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('getOrCreateWallet', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria carteira na primeira vez e reusa depois', async () => {
    const { user } = await createUser();
    const w1 = await getOrCreateWallet(testDb, user.id, 'USDT', 'tron');
    const w2 = await getOrCreateWallet(testDb, user.id, 'USDT', 'tron');
    expect(w1.id).toBe(w2.id);
    const all = await testDb.select().from(cryptoWallets).where(eq(cryptoWallets.userId, user.id));
    expect(all).toHaveLength(1);
  });

  it('rejeita par ativo/rede inexistente', async () => {
    const { user } = await createUser();
    await expect(getOrCreateWallet(testDb, user.id, 'BTC', 'tron')).rejects.toThrow();
  });
});

describe('requestDeposit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera endereço via BSPay e persiste na carteira', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    const r = await requestDeposit(testDb, bspay, { userId: user.id, asset: 'USDT', network: 'tron' });
    expect(r.depositAddress).toBeTruthy();
    const [w] = await testDb.select().from(cryptoWallets).where(eq(cryptoWallets.userId, user.id));
    expect(w.depositAddress).toBe(r.depositAddress);
  });
});
```

> Conferir o nome real do factory do mock em `src/lib/bspay/mock.ts` (pode ser `createMockBspay` ou similar) e ajustar o import.

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: FAIL — módulo inexistente.

- [ ] **Step 3: Implementar**

```ts
// src/services/crypto-wallet.ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { cryptoWallets, type CryptoWallet } from '@/db/schema';
import { getAsset } from '@/lib/crypto/assets';
import { DomainError } from '@/lib/errors';

export async function getOrCreateWallet(db: DB, userId: string, asset: string, network: string): Promise<CryptoWallet> {
  if (!getAsset(asset, network)) throw new DomainError(`ativo/rede não suportado: ${asset}/${network}`, 'UNSUPPORTED_ASSET');
  const [existing] = await db.select().from(cryptoWallets)
    .where(and(eq(cryptoWallets.userId, userId), eq(cryptoWallets.asset, asset), eq(cryptoWallets.network, network)));
  if (existing) return existing;
  const [created] = await db.insert(cryptoWallets).values({ userId, asset, network })
    .onConflictDoNothing({ target: [cryptoWallets.userId, cryptoWallets.asset, cryptoWallets.network] })
    .returning();
  if (created) return created;
  // corrida: outro insert ganhou — reler
  const [w] = await db.select().from(cryptoWallets)
    .where(and(eq(cryptoWallets.userId, userId), eq(cryptoWallets.asset, asset), eq(cryptoWallets.network, network)));
  return w;
}

export interface RequestDepositArgs { userId: string; asset: string; network: string; }
export async function requestDeposit(db: DB, bspay: BspayClient, args: RequestDepositArgs): Promise<{ walletId: string; depositAddress: string; asset: string; network: string; }> {
  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  if (wallet.depositAddress) {
    return { walletId: wallet.id, depositAddress: wallet.depositAddress, asset: args.asset, network: args.network };
  }
  const { depositAddress } = await bspay.createStaticWallet({ asset: args.asset, network: args.network });
  await db.update(cryptoWallets).set({ depositAddress, updatedAt: new Date() }).where(eq(cryptoWallets.id, wallet.id));
  return { walletId: wallet.id, depositAddress, asset: args.asset, network: args.network };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-wallet.ts src/services/crypto-wallet.test.ts
git commit -m "feat(crypto): getOrCreateWallet + requestDeposit"
```

---

### Task 12: requestWithdraw (validação + débito + envio + estorno)

**Files:**
- Modify: `src/services/crypto-wallet.ts`
- Test: `src/services/crypto-wallet.test.ts` (append)

- [ ] **Step 1: Escrever testes falhando**

```ts
// append em src/services/crypto-wallet.test.ts
import { requestWithdraw } from '@/services/crypto-wallet';
import { createCryptoWallet } from '@/test/factories';
import { getCryptoSaldo } from '@/services/crypto-ledger';

describe('requestWithdraw', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('valida endereço errado da rede ANTES de chamar BSPay', async () => {
    const { user } = await createUser();
    await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    await expect(requestWithdraw(testDb, bspay, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: '0x52908400098527886E0F7030069857D2E4169EE7', // EVM numa carteira Tron
      amountHuman: '10',
    })).rejects.toThrow();
  });

  it('debita saldo (valor+taxa) e envia via BSPay', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    const r = await requestWithdraw(testDb, bspay, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', amountHuman: '10',
    });
    expect(r.transacaoId).toBeTruthy();
    // 10 USDT = 10_000_000 base; taxa 1% = 100_000; total 10_100_000
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n - 10_100_000n);
  });

  it('estorna saldo se BSPay rejeitar', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = { ...createMockBspay(), sendCrypto: async () => ({ bspayRef: '', status: 'rejected' as const }) };
    await expect(requestWithdraw(testDb, bspay as any, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', amountHuman: '10',
    })).rejects.toThrow();
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n); // estornado
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: FAIL — `requestWithdraw` inexistente.

- [ ] **Step 3: Implementar**

```ts
// append em src/services/crypto-wallet.ts
import { nanoid } from 'nanoid';
import { getAsset as resolveAsset, toBaseUnits, validateAddress } from '@/lib/crypto/assets';
import { computeCryptoFee, resolveCryptoFeeConfig } from '@/services/fee';
import { debitWithdraw, reverseWithdraw, setWithdrawBspayRef } from '@/services/crypto-ledger';

export interface RequestWithdrawArgs {
  userId: string; asset: string; network: string; address: string; amountHuman: string; externalId?: string;
}
export async function requestWithdraw(db: DB, bspay: BspayClient, args: RequestWithdrawArgs): Promise<{ transacaoId: string }> {
  const asset = resolveAsset(args.asset, args.network);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  if (!validateAddress(args.address, asset)) throw new DomainError('endereço inválido para esta rede', 'INVALID_ADDRESS');

  const amount = toBaseUnits(args.amountHuman, asset);
  if (amount <= 0n) throw new DomainError('valor inválido', 'INVALID_AMOUNT');
  const feeCfg = await resolveCryptoFeeConfig(db, args.userId);
  const fee = computeCryptoFee(amount, feeCfg.withdraw);

  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  const externalId = args.externalId ?? nanoid();

  const { transacaoId } = await debitWithdraw(db, {
    walletId: wallet.id, userId: args.userId, idempotencyKey: externalId,
    amountBaseUnits: amount, feeBaseUnits: fee, custoBspayBaseUnits: 0n,
    asset: args.asset, network: args.network, address: args.address, externalId,
  });

  try {
    const res = await bspay.sendCrypto({ asset: args.asset, network: args.network, address: args.address, amount: args.amountHuman, externalId });
    if (res.status === 'rejected') {
      await reverseWithdraw(db, transacaoId);
      throw new DomainError('envio recusado pelo provedor', 'WITHDRAW_REJECTED');
    }
    await setWithdrawBspayRef(db, transacaoId, res.bspayRef);
    return { transacaoId };
  } catch (err) {
    await reverseWithdraw(db, transacaoId);
    if (err instanceof DomainError) throw err;
    throw new DomainError('falha ao enviar cripto', 'WITHDRAW_FAILED');
  }
}
```

E adicionar o helper em `crypto-ledger.ts`:

```ts
// append em src/services/crypto-ledger.ts
export async function setWithdrawBspayRef(db: AnyDb, transacaoId: string, bspayRef: string): Promise<void> {
  await db.update(cryptoTransactions).set({ bspayRef })
    .where(and(eq(cryptoTransactions.id, transacaoId), eq(cryptoTransactions.estado, 'pending')));
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-wallet.ts src/services/crypto-ledger.ts src/services/crypto-wallet.test.ts
git commit -m "feat(crypto): requestWithdraw com validação, débito e estorno"
```

---

### Task 13: convertQuote + convertExecute

**Files:**
- Modify: `src/services/crypto-wallet.ts`
- Test: `src/services/crypto-wallet.test.ts` (append)

- [ ] **Step 1: Escrever testes falhando**

```ts
// append em src/services/crypto-wallet.test.ts
import { convertQuote, convertExecute } from '@/services/crypto-wallet';
import { contas } from '@/db/schema';

describe('conversão cripto->BRL', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('convertQuote devolve cotação simulada', async () => {
    const { user } = await createUser();
    await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    const q = await convertQuote(testDb, bspay, { userId: user.id, fromAsset: 'USDT', fromNetwork: 'tron', toCurrency: 'BRL', amountHuman: '10' });
    expect(Number(q.toAmount)).toBeGreaterThan(0);
    expect(q.expiresAt).toBeTruthy();
  });

  it('convertExecute move saldo cripto->BRL no ledger', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    await convertExecute(testDb, bspay, { userId: user.id, fromAsset: 'USDT', fromNetwork: 'tron', toCurrency: 'BRL', amountHuman: '10' });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(90_000_000n); // 10 USDT debitado
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBeGreaterThan(0); // creditou BRL
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

```ts
// append em src/services/crypto-wallet.ts
import { applyConversion } from '@/services/crypto-ledger';

export interface ConvertArgs {
  userId: string; fromAsset: string; fromNetwork: string; toCurrency: string; amountHuman: string; externalId?: string;
}

export async function convertQuote(db: DB, bspay: BspayClient, args: ConvertArgs) {
  const asset = resolveAsset(args.fromAsset, args.fromNetwork);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  return bspay.simulateConversion({ base: args.fromAsset, dest: args.toCurrency, amount: args.amountHuman });
}

/** Executa conversão cripto->BRL (v1). Debita carteira cripto, credita saldo BRL. */
export async function convertExecute(db: DB, bspay: BspayClient, args: ConvertArgs): Promise<{ conversionId: string }> {
  const asset = resolveAsset(args.fromAsset, args.fromNetwork);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  if (args.toCurrency !== 'BRL') throw new DomainError('v1 suporta apenas conversão para BRL', 'UNSUPPORTED_CONVERSION');

  const wallet = await getOrCreateWallet(db, args.userId, args.fromAsset, args.fromNetwork);
  const amountBase = toBaseUnits(args.amountHuman, asset);
  const externalId = args.externalId ?? nanoid();

  const exec = await bspay.executeConversion({ base: args.fromAsset, dest: 'BRL', amount: args.amountHuman, externalId });
  const brlCents = Math.round(Number(exec.amountTo) * 100);

  await applyConversion(db, {
    userId: args.userId, idempotencyKey: externalId,
    from: { kind: 'crypto', walletId: wallet.id, asset: args.fromAsset, network: args.fromNetwork, amountBaseUnits: amountBase },
    to: { kind: 'brl', amountCents: brlCents },
    feeBaseUnits: 0n, bspayRef: exec.conversionId,
  });
  return { conversionId: exec.conversionId };
}
```

> **Nota:** o markup de conversão já é aplicado pelo spread/fee da BSPay refletido em `amountTo`. Markup adicional da LaranjaPay na conversão (categoria `conversao`) entra como `feeBaseUnits` no `applyConversion` — em v1 mantido 0 e revisitado com a taxa real da BSPay em mãos. A âncora idempotente (`externalId`) garante que retries não dupliquem.

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-wallet.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-wallet.ts src/services/crypto-wallet.test.ts
git commit -m "feat(crypto): convertQuote + convertExecute cripto->BRL"
```

---

## Phase 7 — Webhook

### Task 14: Webhook de cripto + transições de estado

**Files:**
- Create: `src/routes/api/webhook/bspay-crypto.$token.ts`
- Create: `src/services/crypto-webhook.ts`
- Test: `src/services/crypto-webhook.test.ts`

Estudar `src/routes/api/webhook/bspay.$token.ts` e `src/lib/bspay/webhook.ts` para o padrão de token/dedupe antes de implementar.

- [ ] **Step 1: Escrever testes falhando (lógica de processamento, isolada da rota)**

```ts
// src/services/crypto-webhook.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser, createCryptoWallet } from '@/test/factories';
import { processCryptoWebhook } from '@/services/crypto-webhook';
import { getCryptoSaldo, debitWithdraw } from '@/services/crypto-ledger';
import { cryptoTransactions } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('processCryptoWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('depósito confirmado credita saldo (líquido de taxa)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', depositAddress: 'Taddr' });
    await processCryptoWebhook(testDb, {
      event: 'deposit.confirmed', providerEventId: 'evt-1', transaction_id: 'bsp-1',
      address: 'Taddr', asset: 'USDT', network: 'tron', amount: '100', confirmations: 25, tx_hash: '0xh',
    });
    // 100 USDT - 1% = 99 USDT = 99_000_000 base
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_000_000n);
  });

  it('é idempotente no providerEventId (não credita 2x)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', depositAddress: 'Taddr' });
    const evt = { event: 'deposit.confirmed' as const, providerEventId: 'evt-dup', transaction_id: 'bsp-2', address: 'Taddr', asset: 'USDT', network: 'tron', amount: '100', confirmations: 25, tx_hash: '0xh' };
    await processCryptoWebhook(testDb, evt);
    await processCryptoWebhook(testDb, evt);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_000_000n);
  });

  it('saque completed marca a tx como completed', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'ext-wd',
      amountBaseUnits: 10_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest', externalId: 'ext-wd',
    });
    await processCryptoWebhook(testDb, { event: 'withdraw.completed', providerEventId: 'evt-3', transaction_id: 'bsp-wd', external_id: 'ext-wd', tx_hash: '0xsent', asset: 'USDT', network: 'tron', amount: '10', confirmations: 30 });
    const [tx] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(tx.estado).toBe('completed');
    expect(tx.txHash).toBe('0xsent');
  });

  it('saque failed estorna saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'ext-wf',
      amountBaseUnits: 10_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest', externalId: 'ext-wf',
    });
    await processCryptoWebhook(testDb, { event: 'withdraw.failed', providerEventId: 'evt-4', transaction_id: 'bsp-wf', external_id: 'ext-wf', asset: 'USDT', network: 'tron', amount: '10', confirmations: 0 });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm test src/services/crypto-webhook.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar o processador**

```ts
// src/services/crypto-webhook.ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cryptoWallets, cryptoTransactions, webhookEventos } from '@/db/schema';
import { getAsset, toBaseUnits } from '@/lib/crypto/assets';
import { computeCryptoFee, resolveCryptoFeeConfig } from '@/services/fee';
import { creditDeposit, reverseWithdraw, completeWithdraw } from '@/services/crypto-ledger';

export interface CryptoWebhookPayload {
  event: 'deposit.confirmed' | 'deposit.pending' | 'withdraw.completed' | 'withdraw.failed' | 'conversion.confirmed';
  providerEventId: string;
  transaction_id: string;
  external_id?: string;
  address?: string;
  asset: string;
  network: string;
  amount: string;
  confirmations: number;
  tx_hash?: string;
}

/** Processa evento de cripto da BSPay. Idempotente via webhook_eventos.providerEventId. */
export async function processCryptoWebhook(db: DB, p: CryptoWebhookPayload): Promise<{ processed: boolean }> {
  // dedupe: insere providerEventId; se já existe, no-op.
  const dedupe = await db.insert(webhookEventos).values({ providerEventId: p.providerEventId })
    .onConflictDoNothing({ target: webhookEventos.providerEventId }).returning();
  if (dedupe.length === 0) return { processed: false };

  const asset = getAsset(p.asset, p.network);
  if (!asset) return { processed: true }; // ativo desconhecido: ignora com segurança

  if (p.event === 'deposit.confirmed') {
    // achar carteira pelo endereço de depósito
    const [w] = await db.select().from(cryptoWallets)
      .where(and(eq(cryptoWallets.asset, p.asset), eq(cryptoWallets.network, p.network), eq(cryptoWallets.depositAddress, p.address ?? '')));
    if (!w) return { processed: true };
    const amount = toBaseUnits(p.amount, asset);
    const feeCfg = await resolveCryptoFeeConfig(db, w.userId);
    const fee = computeCryptoFee(amount, feeCfg.deposit);
    await creditDeposit(db, {
      walletId: w.id, userId: w.userId, idempotencyKey: `dep:${p.transaction_id}`,
      amountBaseUnits: amount, feeBaseUnits: fee, custoBspayBaseUnits: 0n,
      asset: p.asset, network: p.network, bspayRef: p.transaction_id, address: p.address, txHash: p.tx_hash,
    });
    return { processed: true };
  }

  if (p.event === 'withdraw.completed' || p.event === 'withdraw.failed') {
    const [tx] = await db.select().from(cryptoTransactions)
      .where(and(eq(cryptoTransactions.idempotencyKey, p.external_id ?? ''), eq(cryptoTransactions.direcao, 'withdraw')));
    if (!tx) return { processed: true };
    if (p.event === 'withdraw.completed') await completeWithdraw(db, tx.id, p.tx_hash ?? '', p.transaction_id);
    else await reverseWithdraw(db, tx.id);
    return { processed: true };
  }

  // conversion.confirmed: a execução já aplicou síncrono via convertExecute (idempotente). No-op seguro.
  return { processed: true };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test src/services/crypto-webhook.test.ts`
Expected: PASS.

- [ ] **Step 5: Criar a rota do webhook**

Espelhar `src/routes/api/webhook/bspay.$token.ts` (validação de token, parse do body, sempre 200). Implementação:

```ts
// src/routes/api/webhook/bspay-crypto.$token.ts
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/webhook/bspay-crypto/$token')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const expected = process.env.BSPAY_CRYPTO_WEBHOOK_TOKEN;
        if (!expected || params.token !== expected) {
          return new Response('forbidden', { status: 403 });
        }
        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return new Response('bad request', { status: 400 }); }

        const { db } = await import('@/db/client');
        const { processCryptoWebhook } = await import('@/services/crypto-webhook');
        const data = (body.data ?? body) as Record<string, any>;
        try {
          await processCryptoWebhook(db, {
            event: String(body.event ?? data.event) as any,
            providerEventId: String(body.event_id ?? data.event_id ?? data.transaction_id),
            transaction_id: String(data.transaction_id ?? ''),
            external_id: data.external_id ? String(data.external_id) : undefined,
            address: data.address ? String(data.address) : undefined,
            asset: String(data.currency ?? data.asset ?? ''),
            network: String(data.chain ?? data.network ?? ''),
            amount: String(data.amount ?? '0'),
            confirmations: Number(data.confirmations ?? 0),
            tx_hash: data.tx_hash ? String(data.tx_hash) : undefined,
          });
        } catch (err) {
          console.error('[bspay-crypto webhook] erro', String(err));
          // 200 mesmo em erro de processamento evita retempestade; reprocessar via reconciliação.
        }
        return new Response('ok', { status: 200 });
      },
    },
  },
});
```

> Confirmar a assinatura exata de `handlers` contra `bspay.$token.ts` (forma de acessar `params`/`request`) e os nomes de campo do payload BSPay na integração real.

- [ ] **Step 6: Commit**

```bash
git add src/services/crypto-webhook.ts src/services/crypto-webhook.test.ts src/routes/api/webhook/bspay-crypto.\$token.ts
git commit -m "feat(crypto): webhook BSPay cripto (depósito/saque) idempotente"
```

---

## Phase 8 — Server Functions (fronteira para a UI)

### Task 15: crypto.functions.ts

**Files:**
- Create: `src/lib/api/crypto.functions.ts`

Estudar `src/lib/api/auth.functions.ts` (padrão `createServerFn`, `requireUserId`, imports dinâmicos server-side) e a instância BSPay em `src/lib/bspay/instance.ts`.

- [ ] **Step 1: Implementar as server functions**

```ts
// src/lib/api/crypto.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const listWalletsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireUserId } = await import('@/lib/session');
  const userId = await requireUserId();
  const { db } = await import('@/db/client');
  const { cryptoWallets } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const { fromBaseUnits, getAsset, listAssets } = await import('@/lib/crypto/assets');
  const rows = await db.select().from(cryptoWallets).where(eq(cryptoWallets.userId, userId));
  const wallets = rows.map((w) => {
    const a = getAsset(w.asset, w.network)!;
    return {
      id: w.id, asset: w.asset, network: w.network, label: a?.label ?? `${w.asset} (${w.network})`,
      saldo: fromBaseUnits(w.saldoBaseUnits, a), pending: fromBaseUnits(w.saldoPendingBaseUnits, a),
      depositAddress: w.depositAddress,
    };
  });
  return { wallets, assets: listAssets().map((a) => ({ symbol: a.symbol, network: a.network, label: a.label })) };
});

export const requestDepositFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ asset: z.string(), network: z.string() }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { db } = await import('@/db/client');
    const { getBspay } = await import('@/lib/bspay/instance');
    const { requestDeposit } = await import('@/services/crypto-wallet');
    return requestDeposit(db, getBspay(), { userId, asset: data.asset, network: data.network });
  });

export const requestWithdrawFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ asset: z.string(), network: z.string(), address: z.string().min(1), amountHuman: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { db } = await import('@/db/client');
    const { getBspay } = await import('@/lib/bspay/instance');
    const { requestWithdraw } = await import('@/services/crypto-wallet');
    return requestWithdraw(db, getBspay(), { userId, ...data });
  });

export const convertQuoteFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ fromAsset: z.string(), fromNetwork: z.string(), toCurrency: z.string(), amountHuman: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { db } = await import('@/db/client');
    const { getBspay } = await import('@/lib/bspay/instance');
    const { convertQuote } = await import('@/services/crypto-wallet');
    return convertQuote(db, getBspay(), { userId, ...data });
  });

export const convertExecuteFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ fromAsset: z.string(), fromNetwork: z.string(), toCurrency: z.string(), amountHuman: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { db } = await import('@/db/client');
    const { getBspay } = await import('@/lib/bspay/instance');
    const { convertExecute } = await import('@/services/crypto-wallet');
    return convertExecute(db, getBspay(), { userId, ...data });
  });
```

> Confirmar o nome exato do getter da instância BSPay em `src/lib/bspay/instance.ts` (pode ser `getBspay`, `bspay`, `getBspayClient`) e ajustar os imports. Confirmar que `db` é exportado de `@/db/client` (visto em outras functions).

- [ ] **Step 2: Typecheck**

Run: `pnpm build`
Expected: sem erros de tipo nas server functions.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/crypto.functions.ts
git commit -m "feat(crypto): server functions (lista/depósito/saque/conversão)"
```

---

## Phase 9 — UI do app

> **Padrões de UI:** seguir `src/routes/app.receber.tsx` (uso de `QRCode.toDataURL`, layout de card), `src/routes/app.enviar.tsx` (formulário, validação, chamada de server fn), e o design system (classes `bg-card`, `text-foreground`, `bg-gradient-brand`, `rounded-2xl`). Roteamento file-based: o nome do arquivo define a rota. Após criar cada rota, o dev server regenera `routeTree.gen.ts` automaticamente.

### Task 16: Nav "Cripto" + rota índice (lista de carteiras)

**Files:**
- Modify: `src/components/app/AppShell.tsx`
- Create: `src/routes/app.cripto.tsx`
- Create: `src/routes/app.cripto.index.tsx`

- [ ] **Step 1: Adicionar item de nav**

Em `src/components/app/AppShell.tsx`: importar `Coins` de `lucide-react` e adicionar entrada no array `NAV` (seguir o shape exato das entradas existentes — `{ to, label, icon }`):

```ts
  { to: '/app/cripto', label: 'Cripto', icon: Coins },
```

- [ ] **Step 2: Criar o layout/outlet da seção**

```tsx
// src/routes/app.cripto.tsx
import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/app/cripto')({
  component: () => <Outlet />,
});
```

- [ ] **Step 3: Criar a rota índice (lista de carteiras)**

```tsx
// src/routes/app.cripto.index.tsx
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { listWalletsFn } from '@/lib/api/crypto.functions';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/')({
  component: CryptoIndex,
});

function CryptoIndex() {
  const { data, isLoading } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });

  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;

  const wallets = data?.wallets ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Cripto</h1>
        <div className="flex gap-2">
          <Link to="/app/cripto/receber" className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground"><ArrowDownLeft className="h-4 w-4" /> Receber</Link>
          <Link to="/app/cripto/enviar" className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground"><ArrowUpRight className="h-4 w-4" /> Enviar</Link>
          <Link to="/app/cripto/converter" className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground"><ArrowLeftRight className="h-4 w-4" /> Converter</Link>
        </div>
      </div>

      {wallets.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          Nenhuma carteira ainda. Toque em <span className="font-semibold text-foreground">Receber</span> para gerar seu primeiro endereço.
        </div>
      ) : (
        <ul className="space-y-3">
          {wallets.map((w) => (
            <li key={w.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div>
                <p className="font-semibold text-foreground">{w.label}</p>
                {Number(w.pending) > 0 && <p className="text-xs text-amber-500">+{w.pending} confirmando…</p>}
              </div>
              <p className="font-mono text-lg font-bold text-foreground">{w.saldo} <span className="text-sm text-muted-foreground">{w.asset}</span></p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Verificar no dev server**

Run: `pnpm dev` e navegar a `/app/cripto` (logado com KYC aprovado).
Expected: página carrega, lista vazia mostra o empty state. Sem erro no console.

- [ ] **Step 5: Commit**

```bash
git add src/components/app/AppShell.tsx src/routes/app.cripto.tsx src/routes/app.cripto.index.tsx src/routeTree.gen.ts
git commit -m "feat(crypto): nav + tela de carteiras cripto"
```

---

### Task 17: Tela Receber (seletor + endereço + QR)

**Files:**
- Create: `src/routes/app.cripto.receber.tsx`

- [ ] **Step 1: Implementar a tela**

```tsx
// src/routes/app.cripto.receber.tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { requestDepositFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { useQuery } from '@tanstack/react-query';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/receber')({ component: Receber });

function Receber() {
  const { data } = useQuery({ queryKey: ['crypto-assets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: async (key: string) => {
      const [asset, network] = key.split(':');
      return requestDepositFn({ data: { asset, network } });
    },
    onSuccess: async (r) => {
      setAddress(r.depositAddress);
      setQr(await QRCode.toDataURL(r.depositAddress, { margin: 1, width: 220 }));
    },
  });

  const assets = data?.assets ?? [];

  return (
    <div className="mx-auto max-w-md space-y-5 p-4">
      <h1 className="text-2xl font-bold text-foreground">Receber cripto</h1>

      <select
        value={sel}
        onChange={(e) => { setSel(e.target.value); setQr(null); setAddress(null); if (e.target.value) mut.mutate(e.target.value); }}
        className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground"
      >
        <option value="">Selecione o ativo e a rede…</option>
        {assets.map((a) => <option key={`${a.symbol}:${a.network}`} value={`${a.symbol}:${a.network}`}>{a.label}</option>)}
      </select>

      {mut.isPending && <div className="flex justify-center py-8"><BrandLoader /></div>}

      {address && qr && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          <img src={qr} alt="QR do endereço" className="mx-auto rounded-lg" />
          <div>
            <p className="text-xs text-muted-foreground">Endereço de depósito</p>
            <p className="break-all font-mono text-sm text-foreground">{address}</p>
          </div>
          <button onClick={() => navigator.clipboard.writeText(address)} className="w-full rounded-xl bg-gradient-brand py-2.5 text-sm font-semibold text-primary-foreground">Copiar endereço</button>
          <p className="text-xs text-amber-500">Envie apenas {sel.split(':')[0]} pela rede {sel.split(':')[1]}. Outra rede = perda do valor.</p>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verificar no dev server**

Navegar a `/app/cripto/receber`, selecionar "USDT (Tron)".
Expected: gera endereço (mock em dev) + QR renderiza. Aviso de rede aparece.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.cripto.receber.tsx src/routeTree.gen.ts
git commit -m "feat(crypto): tela receber com endereço + QR"
```

---

### Task 18: Tela Enviar (validação inline + confirmação)

**Files:**
- Create: `src/routes/app.cripto.enviar.tsx`

- [ ] **Step 1: Implementar a tela**

```tsx
// src/routes/app.cripto.enviar.tsx
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestWithdrawFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { getAsset, validateAddress } from '@/lib/crypto/assets';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';

export const Route = createFileRoute('/app/cripto/enviar')({ component: Enviar });

function Enviar() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const wallets = data?.wallets ?? [];
  const [asset, network] = sel.split(':');
  const assetDef = asset && network ? getAsset(asset, network) : undefined;
  const addressValid = assetDef ? validateAddress(address, assetDef) : false;

  const mut = useMutation({
    mutationFn: () => requestWithdrawFn({ data: { asset, network, address, amountHuman: amount } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['crypto-wallets'] }); navigate({ to: '/app/cripto' }); },
    onError: (e: any) => setError(e?.message ?? 'Falha ao enviar.'),
  });

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Enviar cripto</h1>

      <select value={sel} onChange={(e) => { setSel(e.target.value); setError(null); }} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground">
        <option value="">Selecione a carteira…</option>
        {wallets.map((w) => <option key={w.id} value={`${w.asset}:${w.network}`}>{w.label} — saldo {w.saldo}</option>)}
      </select>

      <div>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Endereço de destino" className="h-11 w-full rounded-xl border border-border bg-background px-3 font-mono text-sm text-foreground" />
        {address && !addressValid && <p className="mt-1 text-xs text-destructive">Endereço inválido para a rede {network}.</p>}
      </div>

      <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Valor" inputMode="decimal" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground" />

      {error && <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <button
        disabled={!sel || !addressValid || !amount || mut.isPending}
        onClick={() => { setError(null); mut.mutate(); }}
        className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {mut.isPending ? <ButtonLoadingContent text="Enviando" /> : 'Enviar'}
      </button>
    </div>
  );
}
```

> A validação de endereço por regex roda **no cliente** (UX imediata) e **no serviço** (`requestWithdraw`, fonte da verdade). Defesa em profundidade.

- [ ] **Step 2: Verificar no dev server**

Navegar a `/app/cripto/enviar`. Colar endereço EVM numa carteira Tron → erro inline aparece, botão desabilitado. Endereço Tron válido → habilita.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.cripto.enviar.tsx src/routeTree.gen.ts
git commit -m "feat(crypto): tela enviar com validação de endereço por rede"
```

---

### Task 19: Tela Converter (cotação com countdown)

**Files:**
- Create: `src/routes/app.cripto.converter.tsx`

- [ ] **Step 1: Implementar a tela**

```tsx
// src/routes/app.cripto.converter.tsx
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { convertQuoteFn, convertExecuteFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';

export const Route = createFileRoute('/app/cripto/converter')({ component: Converter });

function Converter() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<{ toAmount: string; rate: string; fee: string } | null>(null);

  const wallets = data?.wallets ?? [];
  const [fromAsset, fromNetwork] = sel.split(':');

  const quoteMut = useMutation({
    mutationFn: () => convertQuoteFn({ data: { fromAsset, fromNetwork, toCurrency: 'BRL', amountHuman: amount } }),
    onSuccess: (q) => setQuote({ toAmount: q.toAmount, rate: q.rate, fee: q.fee }),
  });

  const execMut = useMutation({
    mutationFn: () => convertExecuteFn({ data: { fromAsset, fromNetwork, toCurrency: 'BRL', amountHuman: amount } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['crypto-wallets'] }); navigate({ to: '/app/cripto' }); },
  });

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Converter para BRL</h1>

      <select value={sel} onChange={(e) => { setSel(e.target.value); setQuote(null); }} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground">
        <option value="">Selecione a carteira…</option>
        {wallets.map((w) => <option key={w.id} value={`${w.asset}:${w.network}`}>{w.label} — saldo {w.saldo}</option>)}
      </select>

      <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, '')); setQuote(null); }} placeholder={`Valor em ${fromAsset || 'cripto'}`} inputMode="decimal" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground" />

      {!quote ? (
        <button disabled={!sel || !amount || quoteMut.isPending} onClick={() => quoteMut.mutate()} className="flex h-11 w-full items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground disabled:opacity-60">
          {quoteMut.isPending ? <ButtonLoadingContent text="Cotando" /> : 'Ver cotação'}
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Você recebe</span><span className="font-bold text-foreground">R$ {quote.toAmount}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Taxa de câmbio</span><span className="text-foreground">{quote.rate}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Taxa</span><span className="text-foreground">{quote.fee}</span></div>
          <button disabled={execMut.isPending} onClick={() => execMut.mutate()} className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {execMut.isPending ? <ButtonLoadingContent text="Convertendo" /> : 'Confirmar conversão'}
          </button>
        </div>
      )}
    </div>
  );
}
```

> Cotação expira (`expiresAt` da simulação). v1: ao confirmar, `convertExecute` re-executa contra a BSPay e usa o `amountTo` real retornado — a tela exibe a estimativa, o servidor garante o valor final. Countdown visual de `expiresAt` é refinamento opcional pós-v1.

- [ ] **Step 2: Verificar no dev server**

Navegar a `/app/cripto/converter`, selecionar carteira, valor, "Ver cotação" → card com estimativa, "Confirmar" → volta à lista.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.cripto.converter.tsx src/routeTree.gen.ts
git commit -m "feat(crypto): tela converter cripto->BRL com cotação"
```

---

### Task 20: Detalhe da transação

**Files:**
- Create: `src/routes/app.cripto.$id.tsx`
- Modify: `src/lib/api/crypto.functions.ts` (adicionar `getCryptoTxFn`)

- [ ] **Step 1: Adicionar server fn de detalhe**

```ts
// append em src/lib/api/crypto.functions.ts
import { z as z2 } from 'zod';
export const getCryptoTxFn = createServerFn({ method: 'GET' })
  .inputValidator(z2.object({ id: z2.string() }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { db } = await import('@/db/client');
    const { cryptoTransactions } = await import('@/db/schema');
    const { and, eq } = await import('drizzle-orm');
    const { fromBaseUnits, getAsset } = await import('@/lib/crypto/assets');
    const [tx] = await db.select().from(cryptoTransactions)
      .where(and(eq(cryptoTransactions.id, data.id), eq(cryptoTransactions.userId, userId)));
    if (!tx) return { tx: null };
    const a = getAsset(tx.asset, tx.network);
    return { tx: {
      id: tx.id, direcao: tx.direcao, estado: tx.estado, asset: tx.asset, network: tx.network,
      amount: a ? fromBaseUnits(tx.amountBaseUnits, a) : String(tx.amountBaseUnits),
      fee: a ? fromBaseUnits(tx.feeBaseUnits, a) : String(tx.feeBaseUnits),
      address: tx.address, txHash: tx.txHash, confirmations: tx.confirmations, createdAt: tx.createdAt,
    } };
  });
```

> Reusa o pattern de `z` já importado no arquivo; o alias `z2` evita conflito se `z` já estiver em uso. Se preferir, reaproveitar o `z` existente.

- [ ] **Step 2: Implementar a tela de detalhe**

```tsx
// src/routes/app.cripto.$id.tsx
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getCryptoTxFn } from '@/lib/api/crypto.functions';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/$id')({ component: Detalhe });

function Detalhe() {
  const { id } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: ['crypto-tx', id], queryFn: () => getCryptoTxFn({ data: { id } }) });

  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;
  const tx = data?.tx;
  if (!tx) return <div className="p-8 text-center text-muted-foreground">Transação não encontrada.</div>;

  const rows: [string, string][] = [
    ['Tipo', tx.direcao],
    ['Estado', tx.estado],
    ['Ativo', `${tx.asset} (${tx.network})`],
    ['Valor', `${tx.amount} ${tx.asset}`],
    ['Taxa', `${tx.fee} ${tx.asset}`],
    ['Confirmações', String(tx.confirmations)],
    ['Endereço', tx.address ?? '—'],
    ['Hash on-chain', tx.txHash ?? '—'],
  ];

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Transação cripto</h1>
      <dl className="space-y-2 rounded-2xl border border-border bg-card p-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 text-sm">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all text-right font-medium text-foreground">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
```

- [ ] **Step 3: Verificar no dev server**

Navegar a `/app/cripto/<id-de-uma-tx>` (pegar id de uma tx criada em dev).
Expected: detalhes renderizam.

- [ ] **Step 4: Commit**

```bash
git add src/routes/app.cripto.\$id.tsx src/lib/api/crypto.functions.ts src/routeTree.gen.ts
git commit -m "feat(crypto): tela de detalhe da transação cripto"
```

---

## Verificação final

- [ ] **Rodar a suíte cripto inteira**

Run: `pnpm test src/lib/crypto src/services/crypto-ledger.test.ts src/services/crypto-wallet.test.ts src/services/crypto-webhook.test.ts src/lib/bspay/real.test.ts src/services/fee.test.ts`
Expected: tudo PASS.

- [ ] **Build de produção**

Run: `pnpm build`
Expected: build OK, sem erros de tipo.

- [ ] **Smoke manual** (dev server): nav Cripto → receber (gera endereço+QR) → enviar (validação de rede) → converter (cotação→confirmar). Todas as telas funcionam com o mock BSPay.

- [ ] **Variáveis de ambiente** — documentar/configurar antes do go-live:
  - `BSPAY_CRYPTO_WEBHOOK_TOKEN` — token na URL do webhook cripto.
  - Confirmar que a credencial BSPay tem cripto habilitado e a URL de postback cripto aponta para `/api/webhook/bspay-crypto/<token>`.

---

## Notas de fase 2 (não implementar agora)

- API pública `/v2/crypto/*` com OAuth + scopes `crypto:read`/`crypto:write` (reusa a camada de serviço, que é agnóstica de transporte).
- Webhooks para a URL do cliente API (reusa `webhook-delivery.ts`).
- Override de taxa cripto por usuário (persistência + `resolveCryptoFeeConfig` real).
- Conversão BRL→cripto e cripto→cripto na UI (o ledger `applyConversion` já suporta).
- Job de reconciliação: `getBalance` cripto BSPay vs soma do ledger por carteira.
- Countdown visual de expiração de cotação.
- Limite diário por valor estimado em BRL nas operações cripto.
- Gate de chave de segurança em saque/conversão (reusar `security-key.ts`).
```
