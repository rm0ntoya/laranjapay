import type { AnalyticsEvent } from './events';

const CONSENT_KEY = 'lp_consent_analytics';
/** Teto da fila: protege contra vazamento se o visitante nunca decidir. */
const FILA_MAX = 30;
const GA_ID = import.meta.env.VITE_GA4_ID as string | undefined;

type DataLayer = { push: (...args: unknown[]) => void };

function dl(): DataLayer | null {
  const g = globalThis as unknown as { dataLayer?: DataLayer };
  if (!g.dataLayer) g.dataLayer = [] as unknown as DataLayer;
  return g.dataLayer ?? null;
}

/**
 * O shim oficial do Google, ao pé da letra: `dataLayer.push(arguments)`.
 *
 * Duas armadilhas moram aqui, e as duas falham em silêncio:
 *  - `push('event', nome, params)` enfileira TRÊS entradas soltas em vez de um
 *    comando; o gtag.js descarta.
 *  - `push([...])` enfileira um array comum. O processador do Google
 *    diferencia o objeto `arguments` de um array, e um array pode ser lido
 *    como evento de GTM em vez de comando gtag.
 *
 * Por isso a função usa `arguments` de verdade, e não rest args.
 */
const gtag = function () {
  // eslint-disable-next-line prefer-rest-params
  dl()?.push(arguments);
} as (...args: unknown[]) => void;

/**
 * Eventos disparados antes de o visitante decidir sobre cookies.
 *
 * Sem isso, tudo que acontece entre o carregamento da página e o clique no
 * banner é perdido — inclusive o `landing_view`, que é o primeiro degrau do
 * funil e acontece em TODA primeira visita. O funil começaria sempre no
 * segundo passo, e a taxa de conversão da landing seria impossível de medir.
 */
let fila: AnalyticsEvent[] = [];

/**
 * Leitura defensiva: janela anônima e navegadores com site data bloqueado
 * lançam no acesso ao localStorage. Sem escolha registrada equivale a negado.
 */
export function getConsent(): boolean | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    if (v === 'granted') return true;
    if (v === 'denied') return false;
    return null;
  } catch {
    return null;
  }
}

export function setConsent(granted: boolean): void {
  try {
    localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
  } catch {
    /* sem persistência: vale só para esta sessão */
  }
  try {
    gtag('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    if (granted) {
      const pendentes = fila;
      fila = [];
      for (const ev of pendentes) gtag('event', ev.name, ev.params);
    } else {
      fila = [];
    }
  } catch (e) {
    console.warn('[analytics] falha ao atualizar consentimento', e);
  }
}

/**
 * Injeta o gtag com Consent Mode v2 em estado negado por padrão. Chamado uma
 * única vez no boot do app. Sem VITE_GA4_ID não faz nada — ambientes de dev e
 * preview ficam limpos sem configuração extra.
 */
export function initAnalytics(): void {
  if (!GA_ID) return;
  const g = globalThis as unknown as { __lpAnalyticsReady?: boolean };
  if (g.__lpAnalyticsReady) return;
  g.__lpAnalyticsReady = true;

  try {
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      wait_for_update: 500,
    });
    gtag('js', new Date());
    gtag('config', GA_ID, { send_page_view: false });

    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(s);

    // Reaplica a escolha já persistida — o consent default acima acabou de
    // zerar o estado, e sem isso quem já aceitou voltaria a não ser medido.
    if (getConsent() === true) setConsent(true);
  } catch (e) {
    console.warn('[analytics] falha ao inicializar', e);
  }
}

/**
 * Envia um evento do dicionário. Nunca lança.
 *
 * Três estados, não dois: consentido envia na hora; recusado descarta; ainda
 * não decidido enfileira, para o evento sair assim que o visitante aceitar.
 */
export function track(event: AnalyticsEvent): void {
  const consentimento = getConsent();
  if (consentimento === false) return;
  if (consentimento === null) {
    if (fila.length < FILA_MAX) fila.push(event);
    return;
  }
  try {
    gtag('event', event.name, event.params);
  } catch (e) {
    console.warn('[analytics] falha ao enviar evento', event.name, e);
  }
}

/**
 * Lê o client_id do cookie `_ga` (formato GA1.1.<client_id>). É o que permite
 * costurar a venda, que nasce no servidor, à visita original da landing.
 */
export function getGaClientId(): string | null {
  try {
    const m = document.cookie.match(/_ga=GA\d\.\d\.(\d+\.\d+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
