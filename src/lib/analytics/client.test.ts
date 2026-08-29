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
