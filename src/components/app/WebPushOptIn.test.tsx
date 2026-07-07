// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { WebPushOptIn } from './WebPushOptIn';

vi.mock('@/lib/api/web-push.functions', () => ({
  registerWebPushFn: vi.fn().mockResolvedValue({ registered: true }),
  unregisterWebPushFn: vi.fn().mockResolvedValue({ removed: true }),
}));

afterEach(() => cleanup());

function mockMatchMedia(standalone: boolean) {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('standalone') ? standalone : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

describe('WebPushOptIn', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('não renderiza nada se o browser não suporta Service Worker/Push', () => {
    mockMatchMedia(true);
    delete (globalThis.navigator as { serviceWorker?: unknown }).serviceWorker;
    const { container } = render(<WebPushOptIn />);
    expect(container.firstChild).toBeNull();
  });

  it('mostra instrução de instalar na tela de início quando não está em modo standalone', () => {
    mockMatchMedia(false);
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: {}, configurable: true });
    (globalThis as unknown as { PushManager: unknown }).PushManager = function () {};
    render(<WebPushOptIn />);
    expect(screen.getByText(/adicione.*tela de início/i)).toBeTruthy();
  });

  it('mostra o botão de ativar notificações quando standalone + suporte presente', () => {
    mockMatchMedia(true);
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: {}, configurable: true });
    (globalThis as unknown as { PushManager: unknown }).PushManager = function () {};
    render(<WebPushOptIn />);
    expect(screen.getByRole('button', { name: /ativar notificações/i })).toBeTruthy();
  });
});
