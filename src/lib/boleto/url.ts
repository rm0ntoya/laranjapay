/**
 * URL pública do boleto renderizado com o template próprio (/boleto/:id).
 * Fallback = link externo do provedor (bank_slip_url) quando APP_URL não está
 * configurado — email precisa de URL absoluta.
 */
export function boletoPublicUrl(boletoId: string, fallback?: string | null): string {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}/boleto/${boletoId}`;
  return fallback ?? "";
}
