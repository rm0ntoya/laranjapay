import { timingSafeEqual } from 'node:crypto';

/** Comparação em tempo constante tolerante a tamanhos diferentes. */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Valida um JWT de assinatura do QStash (HS256 sobre `header.payload`). */
async function verifyQStashSignature(signature: string, keys: string[]): Promise<boolean> {
  const [header, payload, sig] = signature.split('.');
  if (!header || !payload || !sig) return false;
  const encoder = new TextEncoder();
  const data = encoder.encode(`${header}.${payload}`);

  for (const key of keys) {
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        encoder.encode(key),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify'],
      );
      const sigBytes = Uint8Array.from(
        atob(sig.replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0),
      );
      if (await crypto.subtle.verify('HMAC', cryptoKey, sigBytes, data)) return true;
    } catch {
      // tenta a próxima chave
    }
  }
  return false;
}

/**
 * Autoriza uma invocação de cron vinda de QUALQUER um dos dois agendadores. Antes isto era
 * uma cadeia `if/else` — se as signing keys do QStash existissem, o CRON_SECRET deixava de
 * ser aceito, e vice-versa — e cada rota carregava sua própria cópia. Em produção isso
 * derrubou TODOS os crons: o QStash chegava com `Upstash-Signature` mas, sem as signing keys
 * no env, o handler exigia `Authorization: Bearer CRON_SECRET` (header que o QStash não
 * manda) → 401 em série. Aqui as duas provas valem de forma independente:
 *
 *  1. `Authorization: Bearer $CRON_SECRET` — Vercel Cron (que invoca por **GET**) e chamadas
 *     manuais de operação.
 *  2. `Upstash-Signature` válida contra QSTASH_CURRENT/NEXT_SIGNING_KEY — schedules do QStash.
 *
 * Sem nenhum dos dois configurados (dev local), libera.
 */
export async function verifyCronRequest(request: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const keys = [process.env.QSTASH_CURRENT_SIGNING_KEY, process.env.QSTASH_NEXT_SIGNING_KEY]
    .filter(Boolean) as string[];

  if (!cronSecret && keys.length === 0) return true;

  if (cronSecret) {
    const auth = request.headers.get('authorization') ?? '';
    if (safeEqual(auth, `Bearer ${cronSecret}`)) return true;
    // Vercel Cron também manda o secret em x-vercel-cron-signature em alguns setups.
    const vercelHeader = request.headers.get('x-vercel-cron-signature') ?? '';
    if (vercelHeader && safeEqual(vercelHeader, cronSecret)) return true;
  }

  const signature = request.headers.get('upstash-signature');
  if (signature && keys.length > 0) return verifyQStashSignature(signature, keys);

  return false;
}
