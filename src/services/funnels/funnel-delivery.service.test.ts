import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { entregar } from './funnel-delivery.service';

describe('funnel-delivery', () => {
  it('entrega link externo', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'external_link', externalUrl: 'https://t.me/+vip' }, {});
    expect(tg.sent[0].text).toContain('https://t.me/+vip');
  });
  it('entrega mensagem com variáveis', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'message', message: 'Olá {nome}' }, { nome: 'Ana' });
    expect(tg.sent[0].text).toBe('Olá Ana');
  });
  it('entrega invite link de grupo', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'telegram_group', inviteLink: 'https://t.me/+abc' }, {});
    expect(tg.sent[0].text).toContain('https://t.me/+abc');
  });
});
