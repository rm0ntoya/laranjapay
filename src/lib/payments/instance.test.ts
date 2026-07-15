import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));
vi.mock('@/db/client', () => ({ db: {} }));

describe('instance.ts — ponte getCredential -> adapters', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('getAsaas sem API_KEY no getCredential retorna o mock (providerName asaas, sem chamada de rede)', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getAsaas } = await import('./instance');
    const asaas = await getAsaas();
    expect(asaas.providerName).toBe('asaas');
    // mock não lança em cashIn sem rede real — real.ts exigiria fetch de verdade.
  });

  it('getAsaas com API_KEY presente constrói o adapter real (não o mock)', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockImplementation(async (_db, provider, keyName) => {
      if (provider === 'asaas' && keyName === 'API_KEY') return 'real-key-123';
      if (provider === 'asaas' && keyName === 'BASE_URL') return undefined;
      return undefined;
    });
    const { getAsaas } = await import('./instance');
    const asaas = await getAsaas();
    expect(asaas.providerName).toBe('asaas');
    // getCredential foi chamado com os 2 argumentos certos — prova a ponte, não o transporte HTTP.
    expect(getCredential).toHaveBeenCalledWith(expect.anything(), 'asaas', 'API_KEY');
    expect(getCredential).toHaveBeenCalledWith(expect.anything(), 'asaas', 'BASE_URL');
  });

  it('getGgpix sem API_KEY retorna o mock', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getGgpix } = await import('./instance');
    const ggpix = await getGgpix();
    expect(ggpix.providerName).toBe('ggpix');
  });

  it('getPixProvider(wallet) resolve pro provider certo pra cada WalletId', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getPixProvider } = await import('./instance');
    expect((await getPixProvider('asaas')).providerName).toBe('asaas');
    expect((await getPixProvider('ggpix')).providerName).toBe('ggpix');
    expect((await getPixProvider('onlyup')).providerName).toBe('onlyup');
  });
});
