// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const atualizarLinkFn = vi.fn().mockResolvedValue({ id: 'link-id' });
vi.mock('@/lib/api/payment-link.functions', () => ({
  criarLinkFn: vi.fn(),
  atualizarLinkFn: (...args: unknown[]) => atualizarLinkFn(...args),
}));
vi.mock('@/lib/api/coupon.functions', () => ({
  listarCuponsFn: vi.fn().mockResolvedValue([]),
  criarCupomFn: vi.fn(),
  excluirCupomFn: vi.fn(),
}));
vi.mock('@/lib/api/link-asset.functions', () => ({ uploadAssetFn: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

import { LinkEditor } from './LinkEditor';
import { INITIAL_WIZARD_STATE, type WizardState } from './links/wizard/types';

function renderEditor(initial?: Partial<WizardState>) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const state: WizardState = { ...INITIAL_WIZARD_STATE, title: 'Meu link', ...initial };
  return render(
    <QueryClientProvider client={qc}>
      <LinkEditor linkId="link-id" slug="meu-link" initial={state} />
    </QueryClientProvider>
  );
}

describe('LinkEditor — aba Regras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    atualizarLinkFn.mockClear();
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

    fireEvent.click(screen.getByText('Salvar alterações'));

    await waitFor(() => expect(atualizarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (atualizarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('optional');
    expect(payload.emailFieldMode).toBe('required');
    expect(payload.cpfFieldMode).toBe('required');
  });

  it('valores default ao salvar: nome required, email e cpf off', async () => {
    renderEditor();
    fireEvent.click(screen.getByText('Salvar alterações'));
    await waitFor(() => expect(atualizarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (atualizarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('required');
    expect(payload.emailFieldMode).toBe('off');
    expect(payload.cpfFieldMode).toBe('off');
  });

  it('nunca inclui amountCents solto no topo do payload — preço só via planos[]', async () => {
    renderEditor();
    fireEvent.click(screen.getByText('Salvar alterações'));
    await waitFor(() => expect(atualizarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (atualizarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload).not.toHaveProperty('amountCents');
    expect(payload).not.toHaveProperty('priceMode');
    expect(Array.isArray(payload.planos)).toBe(true);
  });
});
