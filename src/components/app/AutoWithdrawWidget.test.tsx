// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AutoWithdrawWidget } from './AutoWithdrawWidget';
import type { AutoWithdrawView } from '@/adapters/auto-withdraw';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>,
}));

afterEach(() => cleanup());

function makeView(overrides: Partial<AutoWithdrawView> = {}): AutoWithdrawView {
  return {
    enabled: true,
    thresholdReais: 100,
    pixKey: 'joao@email.com',
    pixKeyType: 'email',
    recipientName: 'João Silva',
    recipientDocument: null,
    lastRunAt: null,
    ...overrides,
  };
}

describe('AutoWithdrawWidget', () => {
  it('sem config: mostra CTA de configurar', () => {
    render(<AutoWithdrawWidget autoWithdraw={null} />);
    expect(screen.getByText('Configure seu saque automático')).toBeTruthy();
    expect(screen.getByRole('link', { name: /configurar/i })).toBeTruthy();
  });

  it('ativo: mostra badge Ativo, gatilho formatado e chave mascarada', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, thresholdReais: 150 })} />);
    expect(screen.getByText('Ativo')).toBeTruthy();
    expect(screen.getByText(/R\$\s*150,00/)).toBeTruthy();
    expect(screen.getByText(/j\*+@email\.com/)).toBeTruthy();
  });

  it('ativo sem execução prévia: mostra "nunca executado"', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, lastRunAt: null })} />);
    expect(screen.getByText(/nunca executado/i)).toBeTruthy();
  });

  it('ativo com execução prévia: mostra "última execução"', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, lastRunAt: twoHoursAgo })} />);
    expect(screen.getByText(/última execução/i)).toBeTruthy();
  });

  it('inativo (config existe, enabled false): mostra badge Inativo', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: false })} />);
    expect(screen.getByText('Inativo')).toBeTruthy();
  });
});
