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
