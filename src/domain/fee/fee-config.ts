/** Tabela de taxa para UMA direção (cash-in OU cash-out). */
export interface FeeSchedule {
  /** parte percentual em basis points (1% = 100 bps). */
  percentBps: number;
  /** parte fixa em centavos. */
  fixedCents: number;
}

/** Config completa, lida do admin (ver spec §4.1). */
export interface FeeConfig {
  cashIn: FeeSchedule;
  cashOut: FeeSchedule;
  supplierCashIn: FeeSchedule;
  supplierCashOut: FeeSchedule;
}

/** Default operacional até o admin definir (calibrar com custo bspay real — spec §18.1). */
export const DEFAULT_FEE_CONFIG: FeeConfig = {
  cashIn: { percentBps: 200, fixedCents: 50 },
  cashOut: { percentBps: 200, fixedCents: 50 },
  supplierCashIn: { percentBps: 0, fixedCents: 0 },
  supplierCashOut: { percentBps: 0, fixedCents: 0 },
};
