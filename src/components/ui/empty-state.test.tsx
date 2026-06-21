// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Package } from 'lucide-react';
import { EmptyState } from './empty-state';

afterEach(() => cleanup());

describe('EmptyState', () => {
  it('renderiza title e description', () => {
    render(<EmptyState icon={Package} title="Nada aqui" description="Crie o primeiro." />);
    expect(screen.getByText('Nada aqui')).toBeTruthy();
    expect(screen.getByText('Crie o primeiro.')).toBeTruthy();
  });

  it('renderiza a action quando presente', () => {
    render(<EmptyState icon={Package} title="Vazio" action={<button>Criar</button>} />);
    expect(screen.getByText('Criar')).toBeTruthy();
  });

  it('não renderiza description quando ausente', () => {
    render(<EmptyState icon={Package} title="Só título" />);
    expect(screen.getByText('Só título')).toBeTruthy();
    expect(screen.queryByText('Crie o primeiro.')).toBeNull();
  });
});
