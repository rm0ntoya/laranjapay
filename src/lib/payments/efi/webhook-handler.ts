import { parseEfiWebhook } from './webhook';

/**
 * Handler do webhook da Efí. Parseia o payload `{pix:[...]}` e credita cada entrada via
 * processEfiPixKeyPayment (idempotente em 3 camadas). SEMPRE responde 200 quando o token já
 * foi validado na rota — a Efí reenvia em caso de erro, e um crédito duplicado é barrado pela
 * idempotência, não por devolver não-200. Qualquer exceção no processamento é logada e
 * engolida (nunca trava a resposta, nunca 500 pro provedor).
 */
export async function handleEfiWebhook(rawBody: string): Promise<Response> {
  const ok = () => new Response(JSON.stringify({ received: true }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });

  let entries;
  try {
    entries = parseEfiWebhook(rawBody);
  } catch (e) {
    console.error('[efi-webhook] parse falhou', e);
    return ok();
  }
  if (entries.length === 0) return ok();

  try {
    const { getDb } = await import('@/lib/server/db.server');
    const { processEfiPixKeyPayment } = await import('@/services/efi-pix-key-credit');
    const db = getDb();
    for (const entry of entries) {
      try {
        await processEfiPixKeyPayment(db, entry);
      } catch (e) {
        // Uma entrada com erro não pode abortar as demais nem virar 500 pro provedor.
        console.error('[efi-webhook] falha ao processar entrada', { endToEndId: entry.endToEndId, erro: String(e) });
      }
    }
  } catch (e) {
    console.error('[efi-webhook] falha geral no processamento', e);
  }
  return ok();
}
