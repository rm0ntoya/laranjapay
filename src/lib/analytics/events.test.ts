import { describe, it, expect } from 'vitest';
import { motivoSlug, PASSO_NOMES, type AnalyticsEvent } from './events';

describe('motivoSlug', () => {
  it('normaliza mensagem de erro em slug estável', () => {
    expect(motivoSlug('Preencha todos os campos obrigatórios corretamente.')).toBe(
      'preencha_todos_os_campos_obrigatorios_corretamente',
    );
  });

  it('remove acentos e pontuação', () => {
    expect(motivoSlug('Código inválido ou expirado.')).toBe('codigo_invalido_ou_expirado');
  });

  it('trunca em 100 caracteres (limite do GA4 para valor de parâmetro)', () => {
    expect(motivoSlug('a'.repeat(200))).toHaveLength(100);
  });

  it('devolve desconhecido para string vazia', () => {
    expect(motivoSlug('')).toBe('desconhecido');
  });

  it('devolve desconhecido para mensagem só de pontuação', () => {
    expect(motivoSlug('...')).toBe('desconhecido');
  });
});

describe('AnalyticsEvent', () => {
  it('aceita evento de passo com número e nome', () => {
    const ev: AnalyticsEvent = {
      name: 'cadastro_passo_concluido',
      params: { passo: 2, passo_nome: 'endereco' },
    };
    expect(ev.params.passo).toBe(2);
  });

  it('mapeia os cinco passos do wizard', () => {
    expect(Object.keys(PASSO_NOMES)).toHaveLength(5);
    expect(PASSO_NOMES[1]).toBe('dados');
    expect(PASSO_NOMES[5]).toBe('pronto');
  });
});
