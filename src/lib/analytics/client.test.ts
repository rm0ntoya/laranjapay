import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { track, setConsent, getConsent, getGaClientId } from './client';

/**
 * A suíte do projeto roda em ambiente `node`, sem DOM. Em vez de puxar jsdom
 * só para isto, injetamos os globais que o módulo usa — o que também exercita
 * a leitura defensiva: se um deles sumir, `track` ainda não pode lançar.
 */
function fakeStorage() {
  const mapa = new Map<string, string>();
  return {
    getItem: (k: string) => mapa.get(k) ?? null,
    setItem: (k: string, v: string) => void mapa.set(k, v),
    removeItem: (k: string) => void mapa.delete(k),
    clear: () => mapa.clear(),
  };
}

function dataLayer(): unknown[] {
  return (globalThis as unknown as { dataLayer: unknown[] }).dataLayer;
}

describe('client analytics', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    vi.stubGlobal('document', { cookie: '' });
    (globalThis as Record<string, unknown>).dataLayer = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('não envia nada sem consentimento', () => {
    track({ name: 'cadastro_iniciado', params: {} });
    expect(dataLayer()).toHaveLength(0);
  });

  it('getConsent devolve null antes de qualquer escolha', () => {
    expect(getConsent()).toBeNull();
  });

  it('setConsent(true) persiste e libera o envio', () => {
    setConsent(true);
    expect(getConsent()).toBe(true);
    (globalThis as Record<string, unknown>).dataLayer = [];
    track({ name: 'cadastro_iniciado', params: {} });
    expect(dataLayer().length).toBeGreaterThan(0);
  });

  /**
   * O gtag espera UM item array-like por comando. Empurrar os argumentos
   * soltos enfileira três entradas que o gtag.js ignora em silêncio — o
   * dataLayer cresce, o console fica limpo e nada é medido. Foi exatamente
   * esse bug que passou pela primeira versão do teste, que só checava length.
   */
  it('empurra um único comando array-like, no formato do gtag', () => {
    setConsent(true);
    (globalThis as Record<string, unknown>).dataLayer = [];
    track({ name: 'cadastro_passo_erro', params: { passo: 2, motivo: 'cep_nao_encontrado' } });

    expect(dataLayer()).toHaveLength(1);
    const cmd = dataLayer()[0] as unknown as IArguments;
    // Precisa ser o objeto `arguments`, não um array: o processador do Google
    // distingue os dois, e um array pode ser lido como evento de GTM.
    expect(Object.prototype.toString.call(cmd)).toBe('[object Arguments]');
    expect(cmd[0]).toBe('event');
    expect(cmd[1]).toBe('cadastro_passo_erro');
    expect(cmd[2]).toEqual({ passo: 2, motivo: 'cep_nao_encontrado' });
  });

  /**
   * O caso da primeira visita: a página dispara landing_view antes de o
   * visitante decidir. Descartar aqui apaga o primeiro degrau do funil de
   * TODO mundo que chega pela primeira vez — que é a população inteira que o
   * funil existe para medir.
   */
  it('guarda evento disparado antes da decisão e envia no aceite', () => {
    track({ name: 'landing_view', params: { utm_source: 'newsletter' } });
    expect(dataLayer()).toHaveLength(0);

    setConsent(true);

    const nomes = dataLayer().map((c) => Array.from(c as ArrayLike<unknown>)[0]);
    expect(nomes).toEqual(['consent', 'event']);
    const ev = dataLayer()[1] as unknown as IArguments;
    expect(ev[1]).toBe('landing_view');
    expect(ev[2]).toEqual({ utm_source: 'newsletter' });
  });

  it('descarta a fila quando o visitante recusa', () => {
    track({ name: 'landing_view', params: {} });
    setConsent(false);
    const nomes = dataLayer().map((c) => Array.from(c as ArrayLike<unknown>)[0]);
    expect(nomes).toEqual(['consent']);
  });

  it('não envia a fila duas vezes', () => {
    track({ name: 'landing_view', params: {} });
    setConsent(true);
    (globalThis as Record<string, unknown>).dataLayer = [];
    setConsent(true);
    const nomes = dataLayer().map((c) => Array.from(c as ArrayLike<unknown>)[0]);
    expect(nomes).toEqual(['consent']);
  });

  it('limita a fila para não vazar memória se ninguém decidir', () => {
    for (let i = 0; i < 100; i++) track({ name: 'cadastro_iniciado', params: {} });
    setConsent(true);
    expect(dataLayer().length).toBeLessThanOrEqual(31);
  });

  it('setConsent envia um único comando de consent', () => {
    (globalThis as Record<string, unknown>).dataLayer = [];
    setConsent(true);
    expect(dataLayer()).toHaveLength(1);
    const cmd = dataLayer()[0] as unknown[];
    expect(cmd[0]).toBe('consent');
    expect(cmd[1]).toBe('update');
    expect((cmd[2] as { analytics_storage: string }).analytics_storage).toBe('granted');
  });

  it('setConsent(false) persiste a recusa e mantém o no-op', () => {
    setConsent(false);
    expect(getConsent()).toBe(false);
    (globalThis as Record<string, unknown>).dataLayer = [];
    track({ name: 'cadastro_iniciado', params: {} });
    expect(dataLayer()).toHaveLength(0);
  });

  it('track nunca lança, mesmo com dataLayer quebrado', () => {
    setConsent(true);
    (globalThis as Record<string, unknown>).dataLayer = {
      push() {
        throw new Error('boom');
      },
    };
    expect(() => track({ name: 'cadastro_iniciado', params: {} })).not.toThrow();
  });

  it('getConsent devolve null quando localStorage lança (janela anônima)', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('bloqueado');
      },
    });
    expect(getConsent()).toBeNull();
  });

  it('getGaClientId extrai o id do cookie _ga', () => {
    vi.stubGlobal('document', { cookie: '_ga=GA1.1.1234567890.1700000000; outro=x' });
    expect(getGaClientId()).toBe('1234567890.1700000000');
  });

  it('getGaClientId devolve null sem cookie', () => {
    expect(getGaClientId()).toBeNull();
  });
});
