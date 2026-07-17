import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';
import type { WalletId } from '@/lib/payments/types';

/** Nomes de exibição — nunca expor o provedor real ao usuário final (só admin vê o
 *  nome do provedor, em /admin/integracoes e /admin/configuracoes). */
const WALLET_LABELS: Record<WalletId, string> = {
  onlyup: 'PIX Principal',
  ggpix: 'PIX Plus',
  asaas: 'PIX Turbo',
  efi: 'PIX Temporário',
};

/** Mínimos por carteira em centavos — espelha `WALLET_MIN_CENTS` de `cobranca.functions.ts`. */
const WALLET_MIN_CENTS: Record<WalletId, number> = {
  onlyup: 500, // R$ 5,00
  ggpix: 500,  // R$ 5,00
  asaas: 500,  // R$ 5,00
  efi: 500,    // R$ 5,00
};

/** Carteiras ativas pra montar o seletor de Receber. Só carteira habilitada entra — não
 *  faz sentido gerar cobrança numa carteira desativada mesmo que tenha saldo antigo nela.
 *  Fonte de verdade do toggle continua sendo o assert do servidor (`assertWalletEnabled`
 *  no lado de cash-in) — isto aqui é só UI. */
export const getActiveWalletsFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getWalletSettings } = await import('@/services/platform-settings');
    const s = await getWalletSettings(getDb());
    // Asaas primeiro: carteira principal — ordem decide o default do seletor.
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

/** Carteiras pra montar o seletor de Enviar/Sacar: habilitada OU com saldo parado nela
 *  (desativar uma carteira bloqueia dinheiro novo entrando, mas o que já está lá continua
 *  sacável — ver comentário em `assertWalletEnabled`). Carteira desativada-mas-com-saldo
 *  vem com `enabled: false` pra UI marcar "só pra saque". */
export const getSendableWalletsFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getWalletSettings } = await import('@/services/platform-settings');
    const { getSaldoPorCarteira } = await import('@/services/ledger');
    const db = getDb();
    const [s, saldos] = await Promise.all([
      getWalletSettings(db),
      getSaldoPorCarteira(db, context.userId),
    ]);
    const all: Array<{ id: WalletId; enabled: boolean; saldoCents: number }> = [
      { id: 'asaas', enabled: s.asaasEnabled, saldoCents: saldos.asaas },
      { id: 'onlyup', enabled: s.onlyupEnabled, saldoCents: saldos.onlyup },
      { id: 'ggpix', enabled: s.ggpixEnabled, saldoCents: saldos.ggpix },
      // Efí não tem toggle de habilitada (não gera cobrança) — só é sacável quando tem saldo
      // parado nela. `enabled:false` => entra na lista apenas via a cláusula `saldoCents>0`.
      { id: 'efi', enabled: false, saldoCents: saldos.efi },
    ];
    return all
      .filter((w) => w.enabled || w.saldoCents > 0)
      .map((w) => ({
        id: w.id,
        label: WALLET_LABELS[w.id],
        minCents: WALLET_MIN_CENTS[w.id],
        enabled: w.enabled,
        saldoCents: w.saldoCents,
      }));
  });
