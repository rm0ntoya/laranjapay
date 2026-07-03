import { describe, it, expect } from 'vitest';
import { formatDate, formatDateLong, formatTime } from '@/lib/mock-data';

// Regressão: os formatters usavam Intl.DateTimeFormat sem `timeZone` explícito,
// o que faz o resultado depender do fuso horário do runtime que executa o código.
// Em SSR (Vercel, roda em UTC) o resultado difere do client (navegador, America/Sao_Paulo),
// causando "Minified React error #418" (hydration mismatch) em /app/extrato e /app/extrato/:id.
//
// "2026-06-15T01:30:00.000Z" é um instante UTC que cai no dia 14/06 às 22:30 em
// America/Sao_Paulo (UTC-3) — antes da correção, formatar esse mesmo Date sob TZ=UTC
// e TZ=America/Sao_Paulo produzia dias diferentes (15/06 vs 14/06).
const ISO_BORDER = '2026-06-15T01:30:00.000Z';

describe('mock-data formatters (fuso horário fixo Brasil)', () => {
  it('formatDate usa America/Sao_Paulo independente do TZ do processo', () => {
    expect(formatDate(ISO_BORDER)).toBe('14/06/2026');
  });

  it('formatDateLong usa America/Sao_Paulo independente do TZ do processo', () => {
    expect(formatDateLong(ISO_BORDER)).toBe('14 de junho de 2026');
  });

  it('formatTime usa America/Sao_Paulo independente do TZ do processo', () => {
    expect(formatTime(ISO_BORDER)).toBe('22:30');
  });
});
