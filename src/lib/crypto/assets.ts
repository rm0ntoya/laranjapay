export interface CryptoAsset {
  symbol: string;
  network: string;
  decimals: number;
  minConf: number;
  label: string;
  addressRegex: RegExp;
  enabled: boolean;
}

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
  a('USDT', 'tron', 6, 20, 'USDT (Tron)', TRON),
  a('USDC', 'tron', 6, 20, 'USDC (Tron)', TRON),
  a('TRX', 'tron', 6, 20, 'TRX (Tron)', TRON),
  a('ETH', 'ethereum', 18, 12, 'ETH (Ethereum)', EVM),
  a('USDT', 'ethereum', 6, 12, 'USDT (Ethereum)', EVM),
  a('USDC', 'ethereum', 6, 12, 'USDC (Ethereum)', EVM),
  a('BNB', 'bsc', 18, 15, 'BNB (BSC)', EVM),
  a('USDT', 'bsc', 18, 15, 'USDT (BSC)', EVM),
  a('USDC', 'bsc', 18, 15, 'USDC (BSC)', EVM),
  a('POL', 'polygon', 18, 32, 'POL (Polygon)', EVM),
  a('USDT', 'polygon', 6, 32, 'USDT (Polygon)', EVM),
  a('USDC', 'polygon', 6, 32, 'USDC (Polygon)', EVM),
  a('SOL', 'solana', 9, 32, 'SOL (Solana)', SOL),
  a('USDT', 'solana', 6, 32, 'USDT (Solana)', SOL),
  a('USDC', 'solana', 6, 32, 'USDC (Solana)', SOL),
  a('BTC', 'bitcoin', 8, 3, 'Bitcoin', BTC),
  a('ETH', 'arbitrum', 18, 20, 'ETH (Arbitrum)', EVM),
  a('USDT', 'arbitrum', 6, 20, 'USDT (Arbitrum)', EVM),
  a('USDC', 'arbitrum', 6, 20, 'USDC (Arbitrum)', EVM),
  a('ETH', 'base', 18, 20, 'ETH (Base)', EVM),
  a('USDC', 'base', 6, 20, 'USDC (Base)', EVM),
  a('ETH', 'optimism', 18, 20, 'ETH (Optimism)', EVM),
  a('USDT', 'optimism', 6, 20, 'USDT (Optimism)', EVM),
  a('USDC', 'optimism', 6, 20, 'USDC (Optimism)', EVM),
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

export function toBaseUnits(human: string, asset: CryptoAsset): bigint {
  if (!/^\d+(\.\d+)?$/.test(human.trim())) {
    throw new Error(`valor inválido: ${human}`);
  }
  const [intPart, fracPartRaw = ''] = human.trim().split('.');
  const frac = fracPartRaw.slice(0, asset.decimals).padEnd(asset.decimals, '0');
  return BigInt(intPart) * 10n ** BigInt(asset.decimals) + BigInt(frac || '0');
}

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
