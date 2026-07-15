import { eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { pixDictLookups } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { pixKeyLookupCandidates } from '@/domain/pix';

const POSITIVE_TTL_MS = 6 * 60 * 60 * 1000; // 6h — DICT muda raramente
const NEGATIVE_TTL_MS = 10 * 60 * 1000; // 10min — chave pode ser registrada logo depois da consulta

export type DictLookupOutcome =
  | { found: true; ownerName: string; ownerDocument: string; bankName: string; keyType: string }
  | { found: false }
  | { found: null; reason: 'RATE_LIMITED' | 'UNAVAILABLE' };

/** Claim atômico na janela de 60s (máx 4 — margem sob o limite de 5/min da conta Asaas).
 *  Mesmo padrão do tryClaimTempPixKeyCreateSlot: INSERT ... ON CONFLICT com UPDATE
 *  condicional — sem lock distribuído, funciona com N instâncias serverless. */
async function tryClaimDictSlot(db: DB): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO platform_settings (id, dict_window_started_at, dict_window_count, updated_at)
    VALUES ('global', now(), 1, now())
    ON CONFLICT (id) DO UPDATE SET
      dict_window_started_at = CASE
        WHEN platform_settings.dict_window_started_at IS NULL
          OR platform_settings.dict_window_started_at <= now() - interval '60 seconds'
        THEN now() ELSE platform_settings.dict_window_started_at END,
      dict_window_count = CASE
        WHEN platform_settings.dict_window_started_at IS NULL
          OR platform_settings.dict_window_started_at <= now() - interval '60 seconds'
        THEN 1 ELSE platform_settings.dict_window_count + 1 END,
      updated_at = now()
    WHERE platform_settings.dict_window_started_at IS NULL
       OR platform_settings.dict_window_started_at <= now() - interval '60 seconds'
       OR platform_settings.dict_window_count < 4
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  return rows.length > 0;
}

/** Chave do cache inclui o tipo preferido quando informado: a mesma sequência de 11
 *  dígitos pode ser telefone pra um envio e CPF pra outro — resultados não se misturam. */
function cacheKey(raw: string, preferred?: 'PHONE' | 'CPF'): string {
  const norm = raw.trim().toLowerCase();
  return preferred ? `${preferred.toLowerCase()}:${norm}` : norm;
}

/** Consulta DICT com cache e janela global. NUNCA lança pra caller de UI: erro de
 *  provedor vira { found: null, reason } — o envio degrada pra fluxo sem preview.
 *  `preferred` (chave ambígua de 11 dígitos) reordena os candidatos: o tipo escolhido
 *  pelo usuário é tentado primeiro e o outro fica de fallback. */
export async function lookupPixKey(
  db: DB, asaas: AsaasAddressKeysClient, rawKey: string, preferred?: 'PHONE' | 'CPF',
): Promise<DictLookupOutcome> {
  const key = cacheKey(rawKey, preferred);
  const [cached] = await db.select().from(pixDictLookups).where(eq(pixDictLookups.lookupKey, key));
  if (cached) {
    const age = Date.now() - cached.lookedUpAt.getTime();
    const fresh = cached.found ? age < POSITIVE_TTL_MS : age < NEGATIVE_TTL_MS;
    if (fresh) {
      return cached.found
        ? {
            found: true, ownerName: cached.ownerName ?? '', ownerDocument: cached.ownerDocument ?? '',
            bankName: cached.bankName ?? '', keyType: cached.keyType ?? '',
          }
        : { found: false };
    }
  }

  // 1 slot da janela por CONSULTA do usuário (não por candidato): o fallback PHONE→CPF
  // gasta até 2 requests na Asaas, mas contar por consulta mantém a conta simples; o
  // pior caso (só chaves ambíguas) é raro e o cache segura o excesso.
  if (!(await tryClaimDictSlot(db))) return { found: null, reason: 'RATE_LIMITED' };

  try {
    for (const c of pixKeyLookupCandidates(rawKey, preferred)) {
      const r = await asaas.lookupExternalKey(c.key, c.type);
      if (r) {
        const values = {
          lookupKey: key, found: true, ownerName: r.ownerName, ownerDocument: r.ownerDocument,
          bankName: r.bankName, ispb: r.ispb, keyType: r.keyType, lookedUpAt: new Date(),
        };
        await db.insert(pixDictLookups).values(values)
          .onConflictDoUpdate({ target: pixDictLookups.lookupKey, set: values });
        return { found: true, ownerName: r.ownerName, ownerDocument: r.ownerDocument, bankName: r.bankName, keyType: r.keyType };
      }
    }
    await db.insert(pixDictLookups)
      .values({ lookupKey: key, found: false, lookedUpAt: new Date() })
      .onConflictDoUpdate({
        target: pixDictLookups.lookupKey,
        set: { found: false, ownerName: null, ownerDocument: null, bankName: null, ispb: null, keyType: null, lookedUpAt: new Date() },
      });
    return { found: false };
  } catch (err) {
    console.error('[pix-dict-lookup] consulta falhou', err);
    return { found: null, reason: 'UNAVAILABLE' };
  }
}
