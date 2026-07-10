import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';
import type { WalletId } from '@/lib/payments/types';

/** Nomes de exibição — nunca expor o provedor real ao usuário final (só admin vê o
 *  nome do provedor, em /admin/integracoes e /admin/configuracoes). */
const WALLET_LABELS: Record<WalletId, string> = {
  onlyup: 'PIX Principal',
  ggpix: 'PIX Plus',
  asaas: 'PIX Turbo',
};

/** Mínimos por carteira em centavos — espelha `WALLET_MIN_CENTS` de `cobranca.functions.ts`. */
const WALLET_MIN_CENTS: Record<WalletId, number> = {
  onlyup: 500, // R$ 5,00
  ggpix: 500,  // R$ 5,00
  asaas: 500,  // R$ 5,00
};

/** Carteiras ativas pra montar o seletor de Receber/Enviar. Fonte de verdade do toggle
 *  continua sendo o assert do servidor (`assertWalletEnabled`) — isto aqui é só UI. */
export const getActiveWalletsFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getWalletSettings } = await import('@/services/platform-settings');
    const s = await getWalletSettings(getDb());
    // Asaas primeiro: carteira principal — ordem decide o default do seletor
    // (primeira ativa da lista) em Receber/Enviar.
    const all: Array<{ id: WalletId; enabled: boolean; clienteFixo?: boolean }> = [
      { id: 'asaas', enabled: s.asaasEnabled, clienteFixo: s.asaasClienteFixoEnabled },
      { id: 'onlyup', enabled: s.onlyupEnabled },
      { id: 'ggpix', enabled: s.ggpixEnabled },
    ];
    return all
      .filter((w) => w.enabled)
      .map((w) => ({
        id: w.id,
        label: WALLET_LABELS[w.id],
        minCents: WALLET_MIN_CENTS[w.id],
        ...(w.id === 'asaas' ? { clienteFixo: w.clienteFixo } : {}),
      }));
  });
