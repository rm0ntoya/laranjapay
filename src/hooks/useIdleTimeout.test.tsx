// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';
import { useIdleTimeout, setRememberMe, clearRememberMe } from './useIdleTimeout';

const MIN = 60_000;

// O jsdom desta suíte roda em origin opaca, onde `localStorage` fica indefinido — daí o
// stub. O hook já trata a ausência (try/catch), mas sem isto não dá para exercitar o
// caminho do "lembrar de mim".
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => { store.clear(); },
});

beforeEach(() => {
  store.clear();
  clearRememberMe();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('useIdleTimeout', () => {
  it('sem preferência carregada, usa o padrão histórico de 5 minutos', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle));

    act(() => { vi.advanceTimersByTime(5 * MIN - 1000); });
    expect(onIdle).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(2000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('respeita o tempo configurado pelo usuário', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle, { mode: 'web', enabled: true, minutes: 30 }));

    act(() => { vi.advanceTimersByTime(29 * MIN); });
    expect(onIdle).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(2 * MIN); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('atividade reseta a contagem', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle, { mode: 'web', enabled: true, minutes: 10 }));

    act(() => { vi.advanceTimersByTime(9 * MIN); });
    act(() => { window.dispatchEvent(new Event('keydown')); });
    act(() => { vi.advanceTimersByTime(9 * MIN); });
    expect(onIdle).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(2 * MIN); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('no app instalado nunca desloga', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle, { mode: 'app', enabled: true, minutes: 5 }));

    act(() => { vi.advanceTimersByTime(120 * MIN); });
    expect(onIdle).not.toHaveBeenCalled();
  });

  it('toggle desligado nas configurações nunca desloga', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle, { mode: 'web', enabled: false, minutes: 5 }));

    act(() => { vi.advanceTimersByTime(120 * MIN); });
    expect(onIdle).not.toHaveBeenCalled();
  });

  it('"lembrar de mim" do login continua desligando o timer', () => {
    setRememberMe(true);
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(onIdle, { mode: 'web', enabled: true, minutes: 5 }));

    act(() => { vi.advanceTimersByTime(120 * MIN); });
    expect(onIdle).not.toHaveBeenCalled();
  });
});
