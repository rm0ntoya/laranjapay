import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { baseLinkInput } from './payment-link.functions';

// Regressão do Critical achado na revisão da Task 13: `wallet` no schema COMPARTILHADO
// entre criar/atualizar tinha `.default('onlyup')`. No update, omitir wallet virava
// 'onlyup' e sobrescrevia o wallet real do link (quebrando links 'asaas'+acceptsBoleto
// no 1º edite). O fix removeu o default; a chave tem que SUMIR do parse quando omitida,
// pra que o serviço faça `args.wallet ?? existing.wallet` e preserve.
describe('baseLinkInput.wallet — omitido não colapsa pra default (contrato do update)', () => {
  const schema = z.object({ id: z.string().uuid(), ...baseLinkInput });

  it('omitir wallet no parse NÃO produz a chave (nem "onlyup")', () => {
    const parsed = schema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      title: 'Meu link',
      priceMode: 'fixed',
    });
    expect('wallet' in parsed).toBe(false);
    expect((parsed as { wallet?: string }).wallet).toBeUndefined();
  });

  it('wallet explícito ("asaas") é preservado no parse', () => {
    const parsed = schema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      title: 'Meu link',
      priceMode: 'fixed',
      wallet: 'asaas',
    });
    expect(parsed.wallet).toBe('asaas');
  });
});
