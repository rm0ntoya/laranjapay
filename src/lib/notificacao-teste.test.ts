import { describe, it, expect } from 'vitest';
import { buildNotificacaoTeste, computeDelaysSegundos } from '@/lib/notificacao-teste';

describe('buildNotificacaoTeste', () => {
  it('pix_recebido formata o valor em BRL no corpo', () => {
    const { title, body } = buildNotificacaoTeste('pix_recebido', 150.5);
    expect(title).toBe('PIX recebido');
    expect(body).toContain('R$');
    expect(body).toContain('150,50');
  });

  it('saque_enviado usa o texto de venda aprovada, sem nomes', () => {
    const { title, body } = buildNotificacaoTeste('saque_enviado', 30);
    expect(title).toBe('Saque enviado');
    expect(body).toBe('Venda aprovada: R$ 30,00');
  });

  it('cobranca_paga usa o texto de venda aprovada, sem nomes', () => {
    const { title, body } = buildNotificacaoTeste('cobranca_paga', 99.9);
    expect(title).toBe('Cobrança paga');
    expect(body).toBe('Venda aprovada: R$ 99,90');
  });

  it('nenhum template menciona nome de contraparte', () => {
    for (const t of ['pix_recebido', 'saque_enviado', 'cobranca_paga'] as const) {
      const { body } = buildNotificacaoTeste(t, 10);
      expect(body.toLowerCase()).not.toContain('cliente');
    }
  });
});

describe('computeDelaysSegundos', () => {
  it('primeira notificação sempre tem delay 0', () => {
    const delays = computeDelaysSegundos({ quantidade: 3, intervaloModo: 'fixo', intervaloMinMinutos: 5 });
    expect(delays[0]).toBe(0);
  });

  it('modo fixo espaça cada notificação pelo mesmo intervalo', () => {
    const delays = computeDelaysSegundos({ quantidade: 4, intervaloModo: 'fixo', intervaloMinMinutos: 2 });
    expect(delays).toEqual([0, 120, 240, 360]);
  });

  it('quantidade 1 retorna só o delay 0, sem sortear intervalo', () => {
    const delays = computeDelaysSegundos({ quantidade: 1, intervaloModo: 'fixo', intervaloMinMinutos: 10 });
    expect(delays).toEqual([0]);
  });

  it('modo aleatório sorteia dentro do intervalo min/max (random injetável)', () => {
    const delays = computeDelaysSegundos(
      { quantidade: 3, intervaloModo: 'aleatorio', intervaloMinMinutos: 4, intervaloMaxMinutos: 20 },
      () => 0.5, // sempre o meio do intervalo: 4 + 0.5*(20-4) = 12min = 720s
    );
    expect(delays).toEqual([0, 720, 1440]);
  });

  it('modo aleatório com random=0 usa o mínimo do intervalo', () => {
    const delays = computeDelaysSegundos(
      { quantidade: 2, intervaloModo: 'aleatorio', intervaloMinMinutos: 4, intervaloMaxMinutos: 20 },
      () => 0,
    );
    expect(delays).toEqual([0, 240]);
  });
});
