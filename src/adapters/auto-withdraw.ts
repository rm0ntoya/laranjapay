import type { AutoWithdrawalConfig } from '@/db/schema/auto-withdrawal';
import { centsToReais } from '@/adapters/money';

export interface AutoWithdrawView {
  enabled: boolean;
  thresholdReais: number;
  pixKey: string;
  pixKeyType: string;
  recipientName: string;
  recipientDocument: string | null;
  lastRunAt: string | null;
}

export function toAutoWithdrawView(cfg: AutoWithdrawalConfig | null): AutoWithdrawView | null {
  if (!cfg) return null;
  return {
    enabled: cfg.enabled,
    thresholdReais: centsToReais(cfg.thresholdCents),
    pixKey: cfg.pixKey,
    pixKeyType: cfg.pixKeyType,
    recipientName: cfg.recipientName,
    recipientDocument: cfg.recipientDocument,
    lastRunAt: cfg.lastRunAt ? cfg.lastRunAt.toISOString() : null,
  };
}
