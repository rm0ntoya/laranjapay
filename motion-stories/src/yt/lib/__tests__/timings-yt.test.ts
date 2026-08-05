// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {TY, TOTAL_YT, YT_SCENES} from '../timings-yt';

describe('timings-yt', () => {
  it('15 cenas registradas', () => {
    expect(YT_SCENES).toHaveLength(15);
  });

  it('cenas contíguas, sem gap nem sobreposição', () => {
    for (let i = 1; i < YT_SCENES.length; i++) {
      expect(YT_SCENES[i].start).toBe(YT_SCENES[i - 1].start + YT_SCENES[i - 1].dur);
    }
  });

  it('soma fecha em TOTAL_YT', () => {
    const soma = YT_SCENES.reduce((acc, s) => acc + s.dur, 0);
    expect(soma).toBe(4500);
    expect(TOTAL_YT).toBe(4500);
    expect(YT_SCENES[14].start + YT_SCENES[14].dur).toBe(TOTAL_YT);
  });

  it('todo marco interno cai dentro de [0, dur]', () => {
    for (const cena of Object.values(TY)) {
      for (const [marco, valor] of Object.entries(cena)) {
        if (marco === 'start' || marco === 'dur') continue;
        expect(typeof valor).toBe('number');
        expect(valor as number).toBeGreaterThanOrEqual(0);
        expect(valor as number).toBeLessThanOrEqual(cena.dur);
      }
    }
    expect(Object.keys(TY)).toHaveLength(15);
  });
});
