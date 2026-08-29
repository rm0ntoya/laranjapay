/** Nome curto e estável do passo, usado como parâmetro do evento. */
export type PassoNome = 'dados' | 'endereco' | 'email' | 'docs' | 'pronto';

/**
 * Dicionário do funil. Toda medição do produto passa por esta união — é a
 * única fonte de verdade sobre quais eventos existem e quais parâmetros cada
 * um carrega. Nenhum call site chama gtag diretamente.
 *
 * REGRA: nenhum parâmetro pode conter PII (CPF, e-mail, nome, telefone,
 * endereço). Só UUID interno, client_id e valores da venda.
 */
export type AnalyticsEvent =
  | {
      name: 'landing_view';
      params: { utm_source?: string; utm_medium?: string; utm_campaign?: string; ref?: string };
    }
  | { name: 'cta_cadastro_click'; params: { secao: string } }
  | { name: 'cadastro_iniciado'; params: Record<string, never> }
  | { name: 'cadastro_passo_concluido'; params: { passo: number; passo_nome: PassoNome } }
  | { name: 'cadastro_passo_erro'; params: { passo: number; motivo: string } }
  | { name: 'conta_criada'; params: { user_id: string } }
  | { name: 'email_verificado'; params: { user_id: string } }
  | { name: 'kyc_enviado'; params: { user_id: string } }
  | { name: 'kyc_aprovado'; params: { user_id: string } }
  | { name: 'kyc_recusado'; params: { user_id: string } }
  | { name: 'cadastro_concluido'; params: { user_id: string } }
  | { name: 'primeira_cobranca_criada'; params: { user_id: string } }
  | { name: 'primeira_venda'; params: { user_id: string; value: number; currency: 'BRL' } };

export type EventName = AnalyticsEvent['name'];

/** Rótulo legível de cada passo, para o parâmetro passo_nome. */
export const PASSO_NOMES: Record<number, PassoNome> = {
  1: 'dados',
  2: 'endereco',
  3: 'email',
  4: 'docs',
  5: 'pronto',
};

/**
 * Converte a mensagem de erro exibida ao usuário num slug estável, para o
 * parâmetro `motivo`. Sem isso o GA4 mostraria variações da mesma frase como
 * categorias diferentes, e o relatório de abandono viraria ruído.
 */
export function motivoSlug(mensagem: string): string {
  const slug = mensagem
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return 'desconhecido';
  return slug.slice(0, 100);
}
