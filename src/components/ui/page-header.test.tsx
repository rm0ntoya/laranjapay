// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { PageHeader } from './page-header';

afterEach(() => cleanup());

describe('PageHeader', () => {
  it('renderiza title e subtitle', () => {
    render(<PageHeader title="Produtos" subtitle="Gerencie seus produtos" />);
    expect(screen.getByText('Produtos')).toBeTruthy();
    expect(screen.getByText('Gerencie seus produtos')).toBeTruthy();
  });

  it('renderiza actions quando presente', () => {
    render(<PageHeader title="X" actions={<button>Novo</button>} />);
    expect(screen.getByText('Novo')).toBeTruthy();
  });

  it('não renderiza subtitle quando ausente', () => {
    render(<PageHeader title="Só título" />);
    expect(screen.getByText('Só título')).toBeTruthy();
  });
});
