export type CurrencyKind = 'fiat' | 'crypto';

export interface CryptoOption {
  symbol: string;
  network: string;
  label: string; // ex: "USDT (Tron)"
  saldo: string; // saldo humano formatado, ex: "0"
}

export interface CurrencyChoice {
  kind: CurrencyKind;
  // fiat: symbol = 'BRL'. crypto: symbol+network do ativo.
  symbol: string;
  network: string | null;
  label: string;
}

export const FIAT_BRL: CurrencyChoice = { kind: 'fiat', symbol: 'BRL', network: null, label: 'Real brasileiro' };
