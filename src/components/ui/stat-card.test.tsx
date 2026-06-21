// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { StatCard } from './stat-card';

afterEach(() => cleanup());

describe('StatCard', () => {
  it('renderiza label e value', () => {
    render(<StatCard label="Saldo" value="R$ 1.000" />);
    expect(screen.getByText('Saldo')).toBeTruthy();
    expect(screen.getByText('R$ 1.000')).toBeTruthy();
  });

  it('renderiza sub quando presente', () => {
    render(<StatCard label="X" value="10" sub="No período" />);
    expect(screen.getByText('No período')).toBeTruthy();
  });

  it('renderiza delta up com texto', () => {
    render(<StatCard label="X" value="10" delta={{ value: "+12%", direction: "up" }} />);
    expect(screen.getByText('+12%')).toBeTruthy();
  });

  it('renderiza delta down com texto', () => {
    render(<StatCard label="X" value="10" delta={{ value: "-5%", direction: "down" }} />);
    expect(screen.getByText('-5%')).toBeTruthy();
  });

  it('renderiza ícone quando presente', () => {
    const { container } = render(<StatCard label="X" value="10" icon={Wallet} />);
    expect(container.querySelector('svg')).toBeTruthy();
  });
});
