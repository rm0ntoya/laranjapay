import { describe, it, expect } from 'vitest';
import { isBusinessDay, addBusinessDays, nextBusinessDay } from './business-days';

const NO_HOLIDAYS = new Set<string>();
const CHRISTMAS = new Set(['2026-12-25']);

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

describe('isBusinessDay', () => {
  it('sábado e domingo não são úteis', () => {
    expect(isBusinessDay(d('2026-07-18'), NO_HOLIDAYS)).toBe(false); // sábado
    expect(isBusinessDay(d('2026-07-19'), NO_HOLIDAYS)).toBe(false); // domingo
  });
  it('dia de semana sem feriado é útil', () => {
    expect(isBusinessDay(d('2026-07-20'), NO_HOLIDAYS)).toBe(true); // segunda
  });
  it('feriado não é útil mesmo em dia de semana', () => {
    expect(isBusinessDay(d('2026-12-25'), CHRISTMAS)).toBe(false); // sexta
  });
});

describe('addBusinessDays', () => {
  it('D+1 a partir de segunda cai em terça', () => {
    expect(addBusinessDays(d('2026-07-20'), 1, NO_HOLIDAYS).toISOString().slice(0, 10)).toBe('2026-07-21');
  });
  it('D+1 a partir de sexta pula fim de semana e cai em segunda', () => {
    expect(addBusinessDays(d('2026-07-17'), 1, NO_HOLIDAYS).toISOString().slice(0, 10)).toBe('2026-07-20');
  });
  it('pula feriado no meio do caminho', () => {
    // quinta 2026-12-24 + 1 dia útil: sexta é feriado (natal) -> cai no sábado seguinte? não, pula pro próximo dia útil real (segunda 28)
    const r = addBusinessDays(d('2026-12-24'), 1, CHRISTMAS);
    expect(r.toISOString().slice(0, 10)).toBe('2026-12-28');
  });
  it('D+0 em fim de semana retorna o próximo dia útil', () => {
    expect(addBusinessDays(d('2026-07-18'), 0, NO_HOLIDAYS).toISOString().slice(0, 10)).toBe('2026-07-20');
  });
  it('D+0 em dia útil retorna o próprio dia', () => {
    expect(addBusinessDays(d('2026-07-20'), 0, NO_HOLIDAYS).toISOString().slice(0, 10)).toBe('2026-07-20');
  });
});

describe('nextBusinessDay', () => {
  it('a partir de sexta retorna segunda', () => {
    expect(nextBusinessDay(d('2026-07-17'), NO_HOLIDAYS).toISOString().slice(0, 10)).toBe('2026-07-20');
  });
});
