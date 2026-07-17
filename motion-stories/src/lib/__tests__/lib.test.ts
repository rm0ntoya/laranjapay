// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { formatBRL, formatClock } from '../format';
import { typewriter } from '../anim';
import { T, TOTAL_FRAMES } from '../timings';

describe('format', () => {
  it('formatBRL', () => expect(formatBRL(12847.32)).toMatch(/R\$\s?12\.847,32/));
  it('formatClock', () => {
    expect(formatClock(1200)).toBe('20:00');
    expect(formatClock(59)).toBe('00:59');
    expect(formatClock(0)).toBe('00:00');
  });
});

describe('typewriter', () => {
  it('vazio antes do início', () => expect(typewriter('abc', 0, 10, 3)).toBe(''));
  it('completo bem depois do fim', () => expect(typewriter('abc', 100, 10, 3)).toBe('abc'));
  it('parcial no meio', () => {
    const mid = typewriter('abcdef', 16, 10, 3);
    expect(mid.length).toBeGreaterThan(0);
    expect(mid.length).toBeLessThan(6);
    expect('abcdef'.startsWith(mid)).toBe(true);
  });
});

describe('timings', () => {
  it('cenas contíguas e total fecha', () => {
    const scenes = [T.s01, T.s02, T.s03, T.s04, T.s05, T.s06, T.s07, T.s08, T.s09, T.s10];
    for (let i = 1; i < scenes.length; i++)
      expect(scenes[i].start).toBe(scenes[i - 1].start + scenes[i - 1].dur);
    expect(T.s10.start + T.s10.dur).toBe(TOTAL_FRAMES);
  });
});
