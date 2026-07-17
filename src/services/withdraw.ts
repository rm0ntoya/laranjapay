import type { DB } from '@/db/client';
import type { WalletId } from '@/lib/payments/types';
import { getSaldoPorCarteira } from '@/services/ledger';
import { resolveFeeConfig } from '@/services/fee';
import { aMax, cashOut } from '@/domain/fee/fee-engine';
import { criarEnvio, type CriarEnvioInput } from '@/services/envio';
import { listWithdrawalKeys } from '@/services/withdrawal-keys';
import { DomainError } from '@/lib/errors';

const MIN_SACAVEL_CENTS = 100; // abaixo disso não compensa sacar (taxa fixa engoliria)
const ALL_WALLETS: WalletId[] = ['asaas', 'onlyup', 'ggpix', 'efi'];

export interface WalletSaqueLine {
  wallet: WalletId;
  saldoCents: number;
  maxSacavelCents: number; // maior valor sacável tal que valor + taxa <= saldo
  feeCents: number;
}

/** Prévia de quanto dá pra sacar — por carteira, ignora o toggle de habilitada/desativada
 *  (saldo já depositado continua sacável mesmo com a carteira desligada pra cash-in novo). */
export async function previewSaque(db: DB, userId: string, scope: WalletId | 'all'): Promise<WalletSaqueLine[]> {
  const saldos = await getSaldoPorCarteira(db, userId);
  const wallets = scope === 'all' ? ALL_WALLETS : [scope];
  const lines: WalletSaqueLine[] = [];
  for (const wallet of wallets) {
    const saldoCents = saldos[wallet];
    if (saldoCents <= 0) continue;
    const feeCfg = await resolveFeeConfig(db, userId, wallet);
    const maxSacavelCents = aMax(saldoCents, feeCfg.cashOut);
    if (maxSacavelCents < MIN_SACAVEL_CENTS) continue;
    const { feeCents } = cashOut(maxSacavelCents, feeCfg.cashOut);
    lines.push({ wallet, saldoCents, maxSacavelCents, feeCents });
  }
  return lines;
}

export interface ExecutarSaqueInput {
  userId: string;
  pixKeyId: string;
  securityKey: string;
  scope: WalletId | 'all';
  modo: 'tudo' | 'valor';
  valorCents?: number; // só quando modo === 'valor' (exige scope !== 'all')
}

export interface SaqueLegResult {
  wallet: WalletId;
  amountCents: number;
  feeCents: number;
  status: string; // 'completed' | 'processing' | 'failed'
  transacaoId?: string;
  error?: string;
}

/** Executa 1+ saques (um cashout por carteira com saldo, cada um via seu próprio
 *  provedor). Nunca lança por falha de UMA perna — cada carteira é isolada
 *  (transação própria, reversão própria); o caller decide o que fazer com o array
 *  de resultados (ex: se TODAS falharem, tratar como erro geral). */
export async function executarSaque(db: DB, input: ExecutarSaqueInput): Promise<SaqueLegResult[]> {
  if (input.modo === 'valor' && input.scope === 'all') {
    throw new DomainError('valor específico exige escolher uma carteira', 'INVALID_SCOPE');
  }

  const keys = await listWithdrawalKeys(db, input.userId);
  const key = keys.find((k) => k.id === input.pixKeyId);
  if (!key) throw new DomainError('chave PIX não encontrada', 'PIX_KEY_NOT_FOUND');

  const { getPixProvider } = await import('@/lib/payments/instance');

  const legs: Array<{ wallet: WalletId; amountCents: number }> = [];
  if (input.modo === 'valor') {
    if (!input.valorCents || input.valorCents <= 0) {
      throw new DomainError('valor do saque deve ser positivo', 'INVALID_AMOUNT');
    }
    legs.push({ wallet: input.scope as WalletId, amountCents: input.valorCents });
  } else {
    const lines = await previewSaque(db, input.userId, input.scope);
    if (lines.length === 0) throw new DomainError('nenhum saldo disponível pra saque', 'INSUFFICIENT_FUNDS');
    for (const line of lines) legs.push({ wallet: line.wallet, amountCents: line.maxSacavelCents });
  }

  const results: SaqueLegResult[] = [];
  for (const leg of legs) {
    try {
      const provider = await getPixProvider(leg.wallet);
      const idempotencyKey = `saque:${input.userId}:${Date.now()}:${leg.wallet}`;
      const r = await criarEnvio(db, provider, {
        userId: input.userId,
        amountCents: leg.amountCents,
        pixKey: key.pixKey,
        pixKeyType: key.pixKeyType as CriarEnvioInput['pixKeyType'],
        recipientName: key.recipientName,
        recipientDocument: key.recipientDocument ?? undefined,
        securityKey: input.securityKey,
        idempotencyKey,
      });
      results.push({ wallet: leg.wallet, amountCents: leg.amountCents, feeCents: r.feeCents, status: r.status, transacaoId: r.transacaoId });
    } catch (err) {
      results.push({
        wallet: leg.wallet,
        amountCents: leg.amountCents,
        feeCents: 0,
        status: 'failed',
        error: err instanceof DomainError ? err.message : 'falha ao processar saque',
      });
      // chave de segurança errada/bloqueada invalida o resto das pernas também — sem
      // ponto em tentar de novo com a mesma securityKey já sabida ruim. Checa .code
      // (não .name — todas as subclasses de DomainError herdam name:'DomainError').
      if (err instanceof DomainError && (err.code === 'SECURITY_KEY_INVALID' || err.code === 'SECURITY_KEY_LOCKED')) break;
    }
  }
  return results;
}
