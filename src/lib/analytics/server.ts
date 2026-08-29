import type { AnalyticsEvent } from './events';

const ENDPOINT = 'https://www.google-analytics.com/mp/collect';

/**
 * Envia ao GA4 um evento que nasceu no servidor — a venda chega por webhook,
 * sem navegador para disparar gtag. O client_id vem de `users.ga_client_id` e
 * é o que costura a venda à visita original da landing.
 *
 * Nunca lança: analytics não pode derrubar o processamento de um pagamento.
 * Nunca chamar dentro de transação — é I/O externo, e seguraria a linha do
 * banco (mesmo motivo pelo qual push não roda em transação neste projeto).
 */
export async function trackServer(
  clientId: string | null,
  event: AnalyticsEvent,
): Promise<void> {
  const measurementId = process.env.GA4_MEASUREMENT_ID;
  const apiSecret = process.env.GA4_API_SECRET;
  if (!measurementId || !apiSecret) return;
  // Sem client_id o GA4 cria uma sessão órfã, que não se liga a jornada
  // nenhuma — pior que não medir, porque infla o topo do funil.
  if (!clientId) return;

  const userId = 'user_id' in event.params ? String(event.params.user_id) : undefined;

  try {
    const url =
      `${ENDPOINT}?measurement_id=${encodeURIComponent(measurementId)}` +
      `&api_secret=${encodeURIComponent(apiSecret)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        ...(userId ? { user_id: userId } : {}),
        non_personalized_ads: true,
        events: [{ name: event.name, params: event.params }],
      }),
    });
    if (!res.ok) {
      console.warn('[analytics] MP respondeu', res.status, await res.text().catch(() => ''));
    }
  } catch (e) {
    console.warn('[analytics] falha no Measurement Protocol', e);
  }
}

/**
 * Dispara `primeira_venda` a partir do dado que `processCobrancaWebhook`
 * devolve. Existe para os três handlers de provedor (OnlyUp, Asaas, GGPix)
 * compartilharem a mesma chamada em vez de repetirem o bloco.
 *
 * Chamar sempre DEPOIS do commit da transação.
 */
export async function notificarPrimeiraVenda(
  primeiraVenda: { clientId: string | null; userId: string; valorCents: number } | undefined,
): Promise<void> {
  if (!primeiraVenda) return;
  await trackServer(primeiraVenda.clientId, {
    name: 'primeira_venda',
    params: {
      user_id: primeiraVenda.userId,
      value: primeiraVenda.valorCents / 100,
      currency: 'BRL',
    },
  });
}
