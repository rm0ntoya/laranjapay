# Receber Multi-moeda (PIX + Cripto) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unificar a escolha de moeda (PIX/Fiat ou Cripto) no modal de "Receber", com seletor estilo BSPay, modos cripto Carteira-fixa/Cobrança e input de valor cripto polido.

**Architecture:** Componentes de UI isolados (`CurrencySelector`, `CryptoAmountInput`, `CryptoReceiveForm`) compostos dentro do `ReceiveModal` existente. Backend estende `createCryptoDeposit` com `amount` e adiciona `requestCryptoCharge`. PIX intocado.

**Tech Stack:** TanStack Start, React, framer-motion, Tailwind (tokens do design system), lucide-react, `qrcode`, Vitest, Drizzle.

**Spec:** `docs/superpowers/specs/2026-06-19-receber-multimoeda-design.md`

**Convenções:**
- Testes DB: `node_modules/.bin/vitest run <file>` (NÃO `pnpm test`). Postgres de teste em docker (`ultrapay-pg`, :5432) — se parado: `docker start ultrapay-pg`.
- Valores cripto: `bigint` base units; humano↔base via `@/lib/crypto/assets` (`toBaseUnits`/`fromBaseUnits`). Nunca float.
- UI: classes `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-gradient-brand`, `border-border`, `bg-background`, `bg-success/15`, `text-success`. framer-motion já usado no projeto (`AuthCard`, `LandingPage`).
- Após criar rotas, `node_modules/.bin/vite build` regenera `routeTree.gen.ts` e valida tipos.

---

## File Structure

**Criar:**
- `src/components/app/receive/CurrencySelector.tsx` — campo + popover (Fiat/Crypto toggle, busca, lista de ativos).
- `src/components/app/receive/CryptoAmountInput.tsx` — display grande + chips de incremento.
- `src/components/app/receive/CryptoReceiveForm.tsx` — rede + tipo + valor + descrição + gerar + resultado.
- `src/components/app/receive/types.ts` — tipos compartilhados (`CurrencyChoice`).

**Modificar:**
- `src/lib/crypto/assets.ts` — `quickAddFor(asset)` (incrementos sugeridos).
- `src/lib/bspay/types.ts` — `createCryptoDeposit` aceita `amount?`.
- `src/lib/bspay/mock.ts` — refletir `amount`.
- `src/lib/bspay/real.ts` — enviar `amount` no cashin.
- `src/services/crypto-wallet.ts` — `requestCryptoCharge`.
- `src/lib/api/crypto.functions.ts` — `requestCryptoChargeFn`.
- `src/components/app/TransferModals.tsx` — `ReceiveModal` usa `CurrencySelector` + ramo PIX/cripto.
- `src/routes/app.receber.tsx` — abre o modal (thin).
- `src/routes/app.cripto.receber.tsx` — redireciona para `/app/cripto` (modo unificado vive no modal).

---

## Phase 1 — Backend

### Task 1: Incrementos sugeridos por ativo (`quickAddFor`)

**Files:**
- Modify: `src/lib/crypto/assets.ts`
- Test: `src/lib/crypto/assets.test.ts` (append)

- [ ] **Step 1: Escrever teste falhando**

```ts
// append em src/lib/crypto/assets.test.ts
import { quickAddFor } from '@/lib/crypto/assets';

describe('quickAddFor', () => {
  it('BTC: incrementos pequenos', () => {
    expect(quickAddFor(getAsset('BTC', 'bitcoin')!)).toEqual(['0.00001', '0.00005', '0.0001', '0.0005']);
  });
  it('USDT: incrementos inteiros', () => {
    expect(quickAddFor(getAsset('USDT', 'tron')!)).toEqual(['1', '5', '10', '50']);
  });
  it('ETH: incrementos médios', () => {
    expect(quickAddFor(getAsset('ETH', 'ethereum')!)).toEqual(['0.001', '0.005', '0.01', '0.05']);
  });
  it('ativo sem regra específica usa fallback por símbolo conhecido ou genérico', () => {
    const out = quickAddFor(getAsset('SOL', 'solana')!);
    expect(out).toHaveLength(4);
    expect(out.every((s) => /^\d+(\.\d+)?$/.test(s))).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/crypto/assets.test.ts`
Expected: FAIL — `quickAddFor` não exportado.

- [ ] **Step 3: Implementar em `src/lib/crypto/assets.ts`** (adicionar ao final, após `validateAddress`)

```ts
// Incrementos sugeridos (chips) por símbolo. Fallback genérico por ordem de grandeza.
const QUICK_ADD: Record<string, string[]> = {
  BTC: ['0.00001', '0.00005', '0.0001', '0.0005'],
  ETH: ['0.001', '0.005', '0.01', '0.05'],
  BNB: ['0.01', '0.05', '0.1', '0.5'],
  SOL: ['0.1', '0.5', '1', '5'],
  POL: ['1', '5', '10', '50'],
  TRX: ['10', '50', '100', '500'],
  AVAX: ['0.1', '0.5', '1', '5'],
  USDT: ['1', '5', '10', '50'],
  USDC: ['1', '5', '10', '50'],
};

export function quickAddFor(asset: CryptoAsset): string[] {
  return QUICK_ADD[asset.symbol] ?? ['1', '5', '10', '50'];
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/crypto/assets.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/crypto/assets.ts src/lib/crypto/assets.test.ts
git commit -m "feat(crypto): incrementos sugeridos por ativo (quickAddFor)"
```

---

### Task 2: `createCryptoDeposit` aceita `amount`

**Files:**
- Modify: `src/lib/bspay/types.ts`, `src/lib/bspay/mock.ts`, `src/lib/bspay/real.ts`
- Test: `src/lib/bspay/real.test.ts` (append)

- [ ] **Step 1: Atualizar a assinatura em `src/lib/bspay/types.ts`**

Trocar a linha do método `createCryptoDeposit` dentro de `interface BspayClient` para:

```ts
  createCryptoDeposit(input: { asset: string; network: string; externalId: string; amount?: string }): Promise<CryptoDepositResult>;
```

- [ ] **Step 2: Escrever teste falhando em `src/lib/bspay/real.test.ts`** (append)

```ts
describe('createRealBspay - cripto cobrança (amount)', () => {
  it('inclui amount no corpo do cashin quando fornecido', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'dep1', deposit_address: 'Taddr', expires_at: null } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.createCryptoDeposit({ asset: 'BTC', network: 'bitcoin', externalId: 'e1', amount: '0.001' });
    const cashinCall = calls.find((c) => c.url.endsWith('/transactions/cashin'))!;
    const body = JSON.parse((cashinCall.init as any).body);
    expect(body.amount).toBe('0.001');
    expect(body.currency).toBe('BTC');
    expect(body.chain).toBe('bitcoin');
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/bspay/real.test.ts`
Expected: FAIL — `amount` ausente no corpo.

- [ ] **Step 4: Implementar.** Em `src/lib/bspay/real.ts`, no método `createCryptoDeposit`, incluir `amount` condicionalmente:

```ts
    async createCryptoDeposit({ asset, network, externalId, amount }) {
      const { status, json } = await authedFetch('/transactions/cashin', {
        currency: asset, chain: network, external_id: externalId, postback_url: cfg.postbackUrl,
        ...(amount ? { amount } : {}),
      });
      if (status < 200 || status >= 300) throw new Error(`bspay: cashin cripto falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        bspayRef: String(data.transaction_id ?? ''),
        depositAddress: String(data.deposit_address ?? ''),
        expiresAt: data.expires_at ? String(data.expires_at) : null,
      };
    },
```

Em `src/lib/bspay/mock.ts`, atualizar a assinatura do mock para aceitar `amount` (ignora no retorno determinístico):

```ts
    async createCryptoDeposit(input) {
      seq += 1;
      return { bspayRef: `mock-dep-${seq}`, depositAddress: mockAddress(input.network), expiresAt: null };
    },
```

(Já aceita `input` inteiro — nenhuma mudança de runtime, só garante que `input.amount` é tipável.)

- [ ] **Step 5: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/bspay/real.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/bspay/types.ts src/lib/bspay/real.ts src/lib/bspay/mock.ts src/lib/bspay/real.test.ts
git commit -m "feat(crypto): createCryptoDeposit aceita amount (cobrança)"
```

---

### Task 3: `requestCryptoCharge` (serviço de cobrança cripto)

**Files:**
- Modify: `src/services/crypto-wallet.ts`
- Test: `src/services/crypto-wallet.test.ts` (append)

- [ ] **Step 1: Escrever teste falhando**

```ts
// append em src/services/crypto-wallet.test.ts
import { requestCryptoCharge } from '@/services/crypto-wallet';
import { cryptoTransactions } from '@/db/schema';

describe('requestCryptoCharge', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera endereço com valor esperado e persiste tx pending', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    const r = await requestCryptoCharge(testDb, bspay, {
      userId: user.id, asset: 'BTC', network: 'bitcoin', amountHuman: '0.001', descricao: 'Pedido 1',
    });
    expect(r.address).toBeTruthy();
    expect(r.amountHuman).toBe('0.001');
    const [tx] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.userId, user.id));
    expect(tx.direcao).toBe('deposit');
    expect(tx.estado).toBe('pending');
    expect(tx.amountBaseUnits).toBe(100_000n); // 0.001 BTC (8 casas) = 100000 base
    expect(tx.address).toBe(r.address);
  });

  it('rejeita valor <= 0', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    await expect(requestCryptoCharge(testDb, bspay, {
      userId: user.id, asset: 'BTC', network: 'bitcoin', amountHuman: '0', descricao: '',
    })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/services/crypto-wallet.test.ts`
Expected: FAIL — `requestCryptoCharge` inexistente.

- [ ] **Step 3: Implementar.** Append em `src/services/crypto-wallet.ts`. Adicionar imports necessários ao topo se faltarem: `cryptoTransactions` de `@/db/schema`.

```ts
// adicionar cryptoTransactions ao import existente de '@/db/schema':
// import { cryptoWallets, cryptoTransactions, type CryptoWallet } from '@/db/schema';

export interface RequestCryptoChargeArgs {
  userId: string; asset: string; network: string; amountHuman: string; descricao?: string; externalId?: string;
}

export async function requestCryptoCharge(db: DB, bspay: BspayClient, args: RequestCryptoChargeArgs): Promise<{ address: string; amountHuman: string; bspayRef: string }> {
  const asset = getAsset(args.asset, args.network);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  const amount = toBaseUnits(args.amountHuman, asset);
  if (amount <= 0n) throw new DomainError('valor inválido', 'INVALID_AMOUNT');

  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  const externalId = args.externalId ?? nanoid();

  const dep = await bspay.createCryptoDeposit({ asset: args.asset, network: args.network, externalId, amount: args.amountHuman });

  await db.insert(cryptoTransactions).values({
    walletId: wallet.id, userId: args.userId, direcao: 'deposit', estado: 'pending',
    amountBaseUnits: amount, asset: args.asset, network: args.network,
    address: dep.depositAddress, bspayRef: dep.bspayRef, externalId, idempotencyKey: externalId,
  }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey });

  return { address: dep.depositAddress, amountHuman: args.amountHuman, bspayRef: dep.bspayRef };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/services/crypto-wallet.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/crypto-wallet.ts src/services/crypto-wallet.test.ts
git commit -m "feat(crypto): requestCryptoCharge (cobrança com valor)"
```

---

### Task 4: Server function `requestCryptoChargeFn`

**Files:**
- Modify: `src/lib/api/crypto.functions.ts`

- [ ] **Step 1: Adicionar a server fn** (após `requestDepositFn`)

```ts
export const requestCryptoChargeFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      asset: z.string(),
      network: z.string(),
      amountHuman: z.string().min(1),
      descricao: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { requestCryptoCharge } = await import('@/services/crypto-wallet');
    return requestCryptoCharge(getDb(), bspay, { userId, ...data });
  });
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'`
Expected: `0`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/crypto.functions.ts
git commit -m "feat(crypto): server fn requestCryptoChargeFn"
```

---

## Phase 2 — UI (pro max)

### Task 5: Tipos compartilhados + `CurrencySelector`

**Files:**
- Create: `src/components/app/receive/types.ts`
- Create: `src/components/app/receive/CurrencySelector.tsx`

- [ ] **Step 1: Criar `src/components/app/receive/types.ts`**

```tsx
export type CurrencyKind = 'fiat' | 'crypto';

export interface CryptoOption {
  symbol: string;
  network: string;
  label: string;   // ex: "USDT (Tron)"
  saldo: string;   // saldo humano formatado, ex: "0"
}

export interface CurrencyChoice {
  kind: CurrencyKind;
  // fiat: symbol = 'BRL'. crypto: symbol+network do ativo.
  symbol: string;
  network: string | null;
  label: string;
}

export const FIAT_BRL: CurrencyChoice = { kind: 'fiat', symbol: 'BRL', network: null, label: 'Real brasileiro' };
```

- [ ] **Step 2: Criar `src/components/app/receive/CurrencySelector.tsx`**

```tsx
import { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CryptoOption, CurrencyChoice, CurrencyKind } from './types';
import { FIAT_BRL } from './types';

// Cor de avatar por símbolo (fallback cinza). Mantém o visual "BSPay".
const ASSET_COLOR: Record<string, string> = {
  BTC: 'bg-[#F7931A]', ETH: 'bg-[#627EEA]', USDT: 'bg-[#26A17B]', USDC: 'bg-[#2775CA]',
  SOL: 'bg-[#14F195] text-black', BNB: 'bg-[#F3BA2F] text-black', POL: 'bg-[#8247E5]',
  TRX: 'bg-[#EF0027]', AVAX: 'bg-[#E84142]', BRL: 'bg-success',
};

function Avatar({ symbol }: { symbol: string }) {
  return (
    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white', ASSET_COLOR[symbol] ?? 'bg-muted text-foreground')}>
      {symbol.slice(0, 3)}
    </span>
  );
}

export function CurrencySelector({
  value,
  cryptoOptions,
  onChange,
}: {
  value: CurrencyChoice;
  cryptoOptions: CryptoOption[];
  onChange: (c: CurrencyChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CurrencyKind>(value.kind);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const filteredCrypto = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cryptoOptions.filter((o) => !s || o.label.toLowerCase().includes(s) || o.symbol.toLowerCase().includes(s));
  }, [cryptoOptions, q]);

  const fiatMatches = !q.trim() || 'real brasileiro brl'.includes(q.trim().toLowerCase());

  const pick = (c: CurrencyChoice) => { onChange(c); setOpen(false); setQ(''); };

  return (
    <div className="relative" ref={ref}>
      <label className="mb-1.5 block text-sm font-medium text-foreground">Selecione a moeda</label>
      <button
        type="button"
        onClick={() => { setTab(value.kind); setOpen((v) => !v); }}
        className="flex h-14 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 text-left transition-colors hover:border-lp-orange-light/60"
      >
        <Avatar symbol={value.symbol} />
        <span className="flex-1 font-semibold text-foreground">{value.label}</span>
        <ChevronDown className={cn('h-5 w-5 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute z-50 mt-2 w-full overflow-hidden rounded-2xl border border-border bg-card shadow-elevated"
          >
            {/* Header: título + toggle Fiat/Crypto */}
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <span className="text-base font-bold text-foreground">Moeda</span>
              <div className="relative grid grid-cols-2 gap-1 rounded-full bg-muted/60 p-1 text-xs font-semibold">
                {(['fiat', 'crypto'] as CurrencyKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={cn('relative rounded-full px-3 py-1.5 transition-colors', tab === k ? 'text-primary-foreground' : 'text-muted-foreground')}
                  >
                    {tab === k && <motion.span layoutId="cur-tab" className="absolute inset-0 rounded-full bg-gradient-brand" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    <span className="relative z-10">{k === 'fiat' ? 'Fiat' : 'Crypto'}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Busca */}
            <div className="px-3 pt-3">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar moeda..."
                  className="h-10 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
            </div>

            {/* Lista */}
            <div className="max-h-72 overflow-y-auto p-2">
              <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {tab === 'fiat' ? 'Moedas fiat' : 'Criptomoedas'}
              </p>
              {tab === 'fiat'
                ? (fiatMatches && (
                    <Row
                      avatar={<Avatar symbol="BRL" />}
                      title="Real brasileiro"
                      sub="BRL — PIX"
                      selected={value.kind === 'fiat'}
                      onClick={() => pick(FIAT_BRL)}
                    />
                  ))
                : filteredCrypto.map((o) => (
                    <Row
                      key={`${o.symbol}:${o.network}`}
                      avatar={<Avatar symbol={o.symbol} />}
                      title={o.label}
                      sub={`${o.symbol} — ${o.saldo} ${o.symbol}`}
                      selected={value.kind === 'crypto' && value.symbol === o.symbol && value.network === o.network}
                      onClick={() => pick({ kind: 'crypto', symbol: o.symbol, network: o.network, label: o.label })}
                    />
                  ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Row({ avatar, title, sub, selected, onClick }: { avatar: React.ReactNode; title: string; sub: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-muted/60', selected && 'bg-success/10')}
    >
      {avatar}
      <span className="flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      <span className={cn('grid h-5 w-5 place-items-center rounded-full border', selected ? 'border-success bg-success text-white' : 'border-border')}>
        {selected && <Check className="h-3 w-3" />}
      </span>
    </button>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "receive/(types|CurrencySelector)" | head`
Expected: vazio (sem erros nesses arquivos).

- [ ] **Step 4: Commit**

```bash
git add src/components/app/receive/types.ts src/components/app/receive/CurrencySelector.tsx
git commit -m "feat(receber): CurrencySelector (popover Fiat/Crypto estilo BSPay)"
```

---

### Task 6: `CryptoAmountInput` (display grande + chips)

**Files:**
- Create: `src/components/app/receive/CryptoAmountInput.tsx`

- [ ] **Step 1: Criar o componente**

```tsx
import { cn } from '@/lib/utils';
import { getAsset, toBaseUnits, fromBaseUnits, quickAddFor } from '@/lib/crypto/assets';

/**
 * Input de valor cripto: display grande formatado + chips de incremento.
 * `value` e `onChange` em string humana (ex: "0.001"). Soma via base units (sem float).
 */
export function CryptoAmountInput({
  asset,
  network,
  value,
  onChange,
}: {
  asset: string;
  network: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const a = getAsset(asset, network);
  if (!a) return null;

  const display = (() => {
    const human = value.trim() === '' ? '0' : value;
    let base: bigint;
    try { base = toBaseUnits(human, a); } catch { base = 0n; }
    // formata com TODAS as casas do ativo, separador pt-BR
    const full = fromBaseUnits(base, a);
    const [int, frac = ''] = full.split('.');
    return `${int},${frac.padEnd(a.decimals, '0')}`;
  })();

  const addChip = (inc: string) => {
    const cur = value.trim() === '' ? 0n : safeBase(value, asset, network);
    const next = cur + safeBase(inc, asset, network);
    onChange(fromBaseUnits(next, a));
  };

  return (
    <div className="space-y-3">
      <p className="text-center text-3xl font-extrabold tabular-nums tracking-tight text-foreground">
        {display} <span className="text-xl text-muted-foreground">{a.symbol}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {quickAddFor(a).map((inc) => (
          <button
            key={inc}
            type="button"
            onClick={() => addChip(inc)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-lp-orange-light/60 hover:text-lp-orange"
          >
            + {inc} {a.symbol}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange('')}
          className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          limpar
        </button>
      </div>
    </div>
  );
}

function safeBase(human: string, asset: string, network: string): bigint {
  const a = getAsset(asset, network)!;
  try { return toBaseUnits(human, a); } catch { return 0n; }
}
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep "CryptoAmountInput" | head`
Expected: vazio.

- [ ] **Step 3: Commit**

```bash
git add src/components/app/receive/CryptoAmountInput.tsx
git commit -m "feat(receber): CryptoAmountInput (display + chips de incremento)"
```

---

### Task 7: `CryptoReceiveForm` (rede + tipo + valor + resultado)

**Files:**
- Create: `src/components/app/receive/CryptoReceiveForm.tsx`

- [ ] **Step 1: Criar o componente**

```tsx
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Copy, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { listAssets } from '@/lib/crypto/assets';
import { requestDepositFn, requestCryptoChargeFn } from '@/lib/api/crypto.functions';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';
import { CryptoAmountInput } from './CryptoAmountInput';

type Tipo = 'fixa' | 'cobranca';

export function CryptoReceiveForm({ asset, network }: { asset: string; network: string }) {
  // redes disponíveis para o símbolo (para o seletor de rede)
  const networks = useMemo(() => listAssets().filter((a) => a.symbol === asset).map((a) => a.network), [asset]);
  const [net, setNet] = useState(network);
  useEffect(() => setNet(network), [network, asset]);

  const [tipo, setTipo] = useState<Tipo>('fixa');
  const [amount, setAmount] = useState('');
  const [descricao, setDescricao] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ address: string; amountHuman?: string } | null>(null);
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (!result?.address) { setQr(''); return; }
    let cancel = false;
    QRCode.toDataURL(result.address, { margin: 1, width: 220 }).then((u) => !cancel && setQr(u)).catch(() => !cancel && setQr(''));
    return () => { cancel = true; };
  }, [result]);

  const gerar = async () => {
    setError('');
    if (tipo === 'cobranca' && (!amount || Number(amount) <= 0)) { setError('Informe um valor.'); return; }
    setLoading(true);
    try {
      if (tipo === 'fixa') {
        const r = await requestDepositFn({ data: { asset, network: net } });
        setResult({ address: r.depositAddress });
      } else {
        const r = await requestCryptoChargeFn({ data: { asset, network: net, amountHuman: amount, descricao: descricao || undefined } });
        setResult({ address: r.address, amountHuman: r.amountHuman });
      }
    } catch {
      setError('Não foi possível gerar. Verifique se as carteiras estão habilitadas.');
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-4 text-center">
        {result.amountHuman && (
          <p className="text-2xl font-extrabold tabular-nums text-foreground">{result.amountHuman} <span className="text-base text-muted-foreground">{asset}</span></p>
        )}
        <div className="flex justify-center">
          {qr ? <div className="rounded-2xl border border-border bg-white p-4"><img src={qr} width={220} height={220} alt="QR" /></div> : <div className="h-[252px]" />}
        </div>
        <div className="text-left">
          <p className="mb-1.5 text-sm font-medium text-foreground">Endereço ({net})</p>
          <div className="flex items-stretch gap-2">
            <p className="min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">{result.address}</p>
            <button onClick={() => { navigator.clipboard?.writeText(result.address); toast.success('Endereço copiado!'); }} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground">
              <Copy className="h-4 w-4" /> Copiar
            </button>
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-warning/15 p-3 text-left text-xs text-warning-foreground">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Envie apenas <b>{asset}</b> pela rede <b>{net}</b>. Outra rede = perda do valor.</span>
        </div>
        <button onClick={() => setResult(null)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Gerar outro</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Rede */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">Rede</label>
        {networks.length <= 1 ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-3 text-sm font-semibold text-foreground">
            {net} <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{asset}</span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {networks.map((n) => (
              <button key={n} type="button" onClick={() => setNet(n)} className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition-colors', n === net ? 'border-lp-orange-light bg-success/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground')}>{n}</button>
            ))}
          </div>
        )}
      </div>

      {/* Tipo de recebimento */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">Tipo de recebimento</label>
        <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/50 p-1">
          {(['fixa', 'cobranca'] as Tipo[]).map((t) => (
            <button key={t} type="button" onClick={() => setTipo(t)} className={cn('relative rounded-full py-2 text-sm font-semibold transition-colors', tipo === t ? 'text-primary-foreground' : 'text-muted-foreground')}>
              {tipo === t && <motion.span layoutId="tipo-pill" className="absolute inset-0 rounded-full bg-gradient-brand" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative z-10">{t === 'fixa' ? 'Carteira fixa' : 'Cobrança'}</span>
            </button>
          ))}
        </div>
      </div>

      {tipo === 'cobranca' && (
        <>
          <CryptoAmountInput asset={asset} network={net} value={amount} onChange={setAmount} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Descrição</label>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Do que se trata?" className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" />
          </div>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button onClick={gerar} disabled={loading} className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70">
        {loading ? <ButtonLoadingContent text="Gerando" /> : tipo === 'fixa' ? 'Gerar pagamento' : 'Gerar cobrança'}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep "CryptoReceiveForm" | head`
Expected: vazio.

- [ ] **Step 3: Commit**

```bash
git add src/components/app/receive/CryptoReceiveForm.tsx
git commit -m "feat(receber): CryptoReceiveForm (rede/tipo/valor/resultado)"
```

---

### Task 8: Integrar no `ReceiveModal`

**Files:**
- Modify: `src/components/app/TransferModals.tsx`

**Contexto:** `ReceiveModal` (linha ~576) tem `step: "form" | "charge" | "success"`. O passo `form` hoje só tem o input de valor R$. Vamos: importar os componentes; adicionar estado `currency` (default `FIAT_BRL`); buscar opções cripto via `listWalletsFn`; no topo do `form`, renderizar `<CurrencySelector>`; se `currency.kind === 'crypto'`, renderizar `<CryptoReceiveForm>` no lugar do form PIX; se fiat, manter o form PIX atual.

- [ ] **Step 1: Adicionar imports no topo de `TransferModals.tsx`**

```tsx
import { listWalletsFn } from "@/lib/api/crypto.functions";
import { listAssets } from "@/lib/crypto/assets";
import { CurrencySelector } from "@/components/app/receive/CurrencySelector";
import { CryptoReceiveForm } from "@/components/app/receive/CryptoReceiveForm";
import { FIAT_BRL, type CurrencyChoice, type CryptoOption } from "@/components/app/receive/types";
```

- [ ] **Step 2: Dentro de `ReceiveModal`, adicionar estado + carga de opções** (após os `useState` existentes)

```tsx
  const [currency, setCurrency] = useState<CurrencyChoice>(FIAT_BRL);
  const [cryptoOptions, setCryptoOptions] = useState<CryptoOption[]>([]);

  useEffect(() => {
    if (!open) return;
    listWalletsFn()
      .then((d) => {
        const bySymNet = new Map(d.wallets.map((w) => [`${w.asset}:${w.network}`, w.saldo]));
        setCryptoOptions(
          listAssets().map((a) => ({
            symbol: a.symbol, network: a.network, label: a.label,
            saldo: bySymNet.get(`${a.symbol}:${a.network}`) ?? '0',
          })),
        );
      })
      .catch(() => setCryptoOptions(listAssets().map((a) => ({ symbol: a.symbol, network: a.network, label: a.label, saldo: '0' }))));
  }, [open]);
```

- [ ] **Step 3: No bloco `step === "form"`, inserir o seletor no topo e ramificar.** Localizar `{step === "form" && (` dentro do `return (<Modal ...>`. Logo após o `<ModalHeader ... title="Receber dinheiro" .../>`, envolver o conteúdo:

```tsx
          <div className="space-y-4">
            <CurrencySelector value={currency} cryptoOptions={cryptoOptions} onChange={setCurrency} />

            {currency.kind === 'crypto' && currency.network ? (
              <CryptoReceiveForm asset={currency.symbol} network={currency.network} />
            ) : (
              <>
                {/* >>> bloco PIX existente (input de Valor R$, Descrição, botão Gerar) permanece aqui, sem alterações <<< */}
              </>
            )}
          </div>
```

> O conteúdo PIX que já existe dentro de `step === "form"` (label Valor, input R$, descrição, botão "Gerar cobrança") deve ser movido para dentro do `<> ... </>` do ramo fiat. Não altere a lógica PIX (`gerar`, `handleValor`, `numericValor`).

- [ ] **Step 4: Atualizar o subtítulo do header para refletir multi-moeda**

Trocar `subtitle="Gere uma cobrança PIX"` por `subtitle="PIX ou cripto"`.

- [ ] **Step 5: Verificar build (regenera nada de rota, mas valida tipos e bundle)**

Run: `node_modules/.bin/vite build 2>&1 | tail -5`
Expected: `✓ built`. Sem erros de tipo.

- [ ] **Step 6: Smoke manual (dev)**

Run: `node_modules/.bin/vite dev` → abrir app logado → botão "Receber" → o seletor aparece; Fiat mostra o form PIX; trocar para Crypto → escolher Bitcoin → aparece Rede + Tipo (Carteira fixa/Cobrança) → em Cobrança o display grande + chips funcionam.

- [ ] **Step 7: Commit**

```bash
git add src/components/app/TransferModals.tsx
git commit -m "feat(receber): seletor de moeda no ReceiveModal (PIX + cripto)"
```

---

### Task 9: Redirecionar páginas antigas para o modal unificado

**Files:**
- Modify: `src/routes/app.cripto.receber.tsx`
- Modify: `src/routes/app.receber.tsx`

**Contexto:** O fluxo cripto agora vive no modal "Receber". A página `/app/cripto/receber` deixa de ter sentido próprio. `/app/receber` (PIX) pode permanecer como está OU virar atalho que abre o modal — para escopo mínimo, manter `/app/receber` como está e só redirecionar a de cripto.

- [ ] **Step 1: Substituir `src/routes/app.cripto.receber.tsx` por um redirect**

```tsx
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/app/cripto/receber')({
  beforeLoad: () => { throw redirect({ to: '/app/cripto' }); },
  component: () => null,
});
```

- [ ] **Step 2: Build (regenera routeTree, valida)**

Run: `node_modules/.bin/vite build 2>&1 | tail -5`
Expected: `✓ built`.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.cripto.receber.tsx src/routeTree.gen.ts
git commit -m "feat(receber): redireciona /app/cripto/receber para o fluxo unificado"
```

---

## Verificação final

- [ ] **Suíte cripto + bspay + crypto-wallet**

Run: `node_modules/.bin/vitest run src/lib/crypto src/lib/bspay src/services/crypto-wallet.test.ts`
Expected: tudo PASS.

- [ ] **Typecheck + build**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`; `node_modules/.bin/vite build` → `✓ built`.

- [ ] **Smoke visual:** modal Receber → Fiat (PIX funciona igual antes) → Crypto (Bitcoin/USDT) → Carteira fixa gera endereço+QR; Cobrança com chips gera endereço+QR+valor. Aviso de rede aparece.

> **Nota prod:** as funções cripto exigem a migration `0011` aplicada em produção (`DATABASE_URL=<prod> node_modules/.bin/tsx src/db/migrate.ts`). Sem ela, "Carteira fixa"/"Cobrança" dão erro ao gerar (o seletor e o form aparecem normalmente; PIX funciona).

## Não-objetivos (YAGNI)

- Sem confirmação ao vivo de depósito cripto no modal (crédito via webhook).
- Sem outras moedas fiat além de BRL.
- `/app/receber` (PIX) permanece como página; só a de cripto é redirecionada.
