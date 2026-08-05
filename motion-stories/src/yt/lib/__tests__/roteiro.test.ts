// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {ROTEIRO} from '../roteiro';
import {TY} from '../timings-yt';

const PALAVRAS_POR_SEGUNDO_MAX = 3.0;

describe('roteiro', () => {
  it('tem um beat por cena, na ordem da timeline', () => {
    const ids = Object.keys(TY);
    expect(ROTEIRO.map((b) => b.cena)).toEqual(ids);
  });

  it('nenhuma fala é longa demais pro tempo da cena', () => {
    for (const beat of ROTEIRO) {
      const cena = TY[beat.cena];
      const segundos = cena.dur / 30;
      const palavras = beat.fala.trim().split(/\s+/).length;
      expect(palavras / segundos).toBeLessThanOrEqual(PALAVRAS_POR_SEGUNDO_MAX);
    }
  });

  it('nenhuma fala está vazia', () => {
    for (const beat of ROTEIRO) expect(beat.fala.trim().length).toBeGreaterThan(0);
  });

  it('não promete ausência de taxa', () => {
    const texto = ROTEIRO.map((b) => b.fala).join(' ').toLowerCase();
    expect(texto).not.toContain('sem taxa');
    expect(texto).not.toContain('nenhuma taxa');
    expect(texto).toContain('vinte por cento');
  });
});
