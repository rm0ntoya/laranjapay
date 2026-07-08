import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { DomainError } from '@/lib/errors';

/** Bloqueia loopback, privado (RFC1918), link-local, CGNAT, multicast e reservado. */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // "this network"
  if (a === 10) return true; // RFC1918
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local + cloud metadata (169.254.169.254)
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT (RFC6598)
  if (a >= 224) return true; // multicast + reserved
  return false;
}

/** Bloqueia loopback (::1), link-local (fe80::/10), ULA (fc00::/7) e IPv4 mapeado privado. */
function isPrivateIPv6(ip: string): boolean {
  const norm = ip.toLowerCase();
  if (norm === '::1' || norm === '::') return true;
  if (norm.startsWith('fe80:') || norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) return true;
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // ULA fc00::/7
  const mapped = norm.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return false;
}

function isPrivateIP(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) return isPrivateIPv6(ip);
  return true; // não parseável como IP → trata como inseguro
}

/**
 * Valida uma URL de webhook fornecida pelo usuário contra SSRF: exige https,
 * proíbe host literal privado e resolve DNS pra proibir também hosts públicos
 * que apontam pra IP privado/metadata endpoint. Lança DomainError se inseguro.
 *
 * Chamar tanto ao salvar (create/update) quanto de novo logo antes de cada
 * fetch de entrega (webhook-delivery.ts), pois DNS pode mudar entre as duas
 * (DNS rebinding).
 */
export async function assertSafeWebhookUrl(rawUrl: string): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new DomainError('URL de webhook inválida', 'INVALID_WEBHOOK_URL');
  }
  if (url.protocol !== 'https:') {
    throw new DomainError('URL de webhook deve usar https://', 'INVALID_WEBHOOK_URL');
  }

  const hostname = url.hostname;
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new DomainError('URL de webhook não pode apontar para host local', 'UNSAFE_WEBHOOK_URL');
  }

  const literalVersion = isIP(hostname);
  if (literalVersion) {
    if (isPrivateIP(hostname)) {
      throw new DomainError('URL de webhook não pode apontar para IP privado/interno', 'UNSAFE_WEBHOOK_URL');
    }
    return;
  }

  let records: { address: string }[];
  try {
    records = await lookup(hostname, { all: true });
  } catch {
    throw new DomainError('não foi possível resolver o host da URL de webhook', 'INVALID_WEBHOOK_URL');
  }
  if (records.length === 0 || records.some((r) => isPrivateIP(r.address))) {
    throw new DomainError('URL de webhook não pode apontar para IP privado/interno', 'UNSAFE_WEBHOOK_URL');
  }
}
