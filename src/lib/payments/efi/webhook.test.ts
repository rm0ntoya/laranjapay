import { describe, it, expect } from 'vitest';
import { parseEfiWebhook } from './webhook';

describe('parseEfiWebhook', () => {
  it('converte valor decimal em reais pra centavos e mapeia campos', () => {
    const body = JSON.stringify({
      pix: [{
        endToEndId: 'E12345678202012211343',
        txid: 'tx-1',
        chave: 'abc-evp',
        valor: '0.01',
        horario: '2020-12-21T13:40:34.000Z',
        infoPagador: 'obrigado',
      }],
    });
    const entries = parseEfiWebhook(body);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      endToEndId: 'E12345678202012211343',
      txid: 'tx-1',
      chave: 'abc-evp',
      amountCents: 1,
      horario: '2020-12-21T13:40:34.000Z',
      infoPagador: 'obrigado',
    });
  });

  it('arredonda centavos corretamente (evita erro de ponto flutuante)', () => {
    const entries = parseEfiWebhook(JSON.stringify({ pix: [{ txid: 't', valor: '19.99' }] }));
    expect(entries[0].amountCents).toBe(1999);
  });

  it('processa múltiplas entradas no mesmo payload', () => {
    const entries = parseEfiWebhook(JSON.stringify({
      pix: [{ txid: 'a', valor: '1.00' }, { txid: 'b', valor: '2.50' }],
    }));
    expect(entries.map((e) => e.amountCents)).toEqual([100, 250]);
  });

  it('corpo inválido ou sem pix retorna array vazio (nunca lança)', () => {
    expect(parseEfiWebhook('não é json')).toEqual([]);
    expect(parseEfiWebhook('{}')).toEqual([]);
    expect(parseEfiWebhook(JSON.stringify({ pix: 'x' }))).toEqual([]);
  });

  it('descarta entrada sem endToEndId nem txid (indeduplicável)', () => {
    const entries = parseEfiWebhook(JSON.stringify({ pix: [{ valor: '1.00', chave: 'k' }] }));
    expect(entries).toEqual([]);
  });

  it('valor ausente/negativo/NaN vira 0 centavos', () => {
    const entries = parseEfiWebhook(JSON.stringify({
      pix: [
        { txid: 'a' },
        { txid: 'b', valor: '-5' },
        { txid: 'c', valor: 'abc' },
      ],
    }));
    expect(entries.map((e) => e.amountCents)).toEqual([0, 0, 0]);
  });
});
