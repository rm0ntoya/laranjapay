// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const criarLinkFn = vi.fn().mockResolvedValue({ id: 'new-id' });
vi.mock('@/lib/api/payment-link.functions', () => ({
  criarLinkFn: (...args: unknown[]) => criarLinkFn(...args),
  atualizarLinkFn: vi.fn(),
}));
vi.mock('@/lib/api/product.functions', () => ({ listarProdutosFn: vi.fn().mockResolvedValue([]) }));
vi.mock('@/lib/api/coupon.functions', () => ({
  listarCuponsFn: vi.fn().mockResolvedValue([]),
  criarCupomFn: vi.fn(),
  excluirCupomFn: vi.fn(),
}));
vi.mock('@/lib/api/link-asset.functions', () => ({ uploadAssetFn: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

import { LinkEditor } from './LinkEditor';

function renderEditor(initial?: { title: string }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <LinkEditor initial={initial ?? { title: 'Meu link' }} mode="novo" />
    </QueryClientProvider>
  );
}

describe('LinkEditor — aba Regras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    criarLinkFn.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('envia os 3 selects de campo no payload ao salvar', async () => {
    renderEditor();
    fireEvent.click(screen.getByText('Regras'));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'optional' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'required' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: 'required' } });

    const buttons = screen.getAllByText('Criar link');
    fireEvent.click(buttons[0]);

    await waitFor(() => expect(criarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (criarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('optional');
    expect(payload.emailFieldMode).toBe('required');
    expect(payload.cpfFieldMode).toBe('required');
  });

  it('valores default ao criar: nome required, email e cpf off', async () => {
    renderEditor();
    const buttons = screen.getAllByText('Criar link');
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(criarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (criarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('required');
    expect(payload.emailFieldMode).toBe('off');
    expect(payload.cpfFieldMode).toBe('off');
  });
});
