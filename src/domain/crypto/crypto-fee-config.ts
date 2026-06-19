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
