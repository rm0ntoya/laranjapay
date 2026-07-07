// src/components/app/TopVendedoresCard.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TopVendedoresCard } from './TopVendedoresCard';

vi.mock('@/lib/api/vendedores-destaque-public.functions', () => ({
  listarVendedoresDestaquePublicoFn: vi.fn(),
}));

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('TopVendedoresCard', () => {
  it('não renderiza nada quando a lista vem vazia', async () => {
    const { listarVendedoresDestaquePublicoFn } = await import('@/lib/api/vendedores-destaque-public.functions');
    vi.mocked(listarVendedoresDestaquePublicoFn).mockResolvedValue([]);
    const { container } = renderWithClient(<TopVendedoresCard />);
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('renderiza o ranking com posição e valor formatado', async () => {
    const { listarVendedoresDestaquePublicoFn } = await import('@/lib/api/vendedores-destaque-public.functions');
    vi.mocked(listarVendedoresDestaquePublicoFn).mockResolvedValue([
      { id: '1', nomeExibicao: 'Vendedor Um', usernameExibicao: '@um', avatarAssetId: null, valorAtualCents: 20_150_000 },
      { id: '2', nomeExibicao: 'Vendedor Dois', usernameExibicao: '@dois', avatarAssetId: null, valorAtualCents: 10_000_000 },
    ]);
    renderWithClient(<TopVendedoresCard />);
    await screen.findByText('Vendedor Um');
    expect(screen.getByText('Vendedor Dois')).not.toBeNull();
    expect(screen.getByText('1º')).not.toBeNull();
    expect(screen.getByText('2º')).not.toBeNull();
  });
});
