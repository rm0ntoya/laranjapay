import { describe, it, expect } from 'vitest';
import { boletoEmailTemplate, boletoReminderEmail } from './templates';

describe('boletoEmailTemplate', () => {
  it('inclui valor, vencimento, link do PDF e linha digitável', () => {
    const t = boletoEmailTemplate({
      valorReais: '100,00',
      dueDateBR: '01/08/2026',
      bankSlipUrl: 'https://x/pdf',
      identificationField: '00190...',
      merchantName: 'Loja',
    });
    expect(t.subject).toContain('01/08/2026');
    expect(t.html).toContain('100,00');
    expect(t.html).toContain('https://x/pdf');
    expect(t.html).toContain('00190...');
  });

  it('inclui descrição quando fornecida e omite bloco de linha digitável quando ausente', () => {
    const t = boletoEmailTemplate({
      valorReais: '250,50',
      descricao: 'Mensalidade de julho',
      dueDateBR: '15/07/2026',
      bankSlipUrl: 'https://x/pdf2',
      merchantName: 'Loja',
    });
    expect(t.html).toContain('Mensalidade de julho');
    expect(t.html).not.toContain('Linha digitável');
    expect(t.text).toContain('250,50');
    expect(t.text).toContain('https://x/pdf2');
  });
});

describe('boletoReminderEmail', () => {
  it('before avisa que o vencimento é em 3 dias', () => {
    const t = boletoReminderEmail({
      kind: 'before',
      valorReais: '75,00',
      dueDateBR: '20/08/2026',
      bankSlipUrl: 'u',
      merchantName: 'Loja',
      hasInterestOrFine: false,
    });
    expect(t.subject.toLowerCase()).toContain('3 dias');
    expect(t.html.toLowerCase()).not.toMatch(/juros|multa/);
  });

  it('due avisa que o vencimento é hoje', () => {
    const t = boletoReminderEmail({
      kind: 'due',
      valorReais: '30,00',
      dueDateBR: '21/08/2026',
      bankSlipUrl: 'u',
      merchantName: 'Loja',
      hasInterestOrFine: false,
    });
    expect(t.subject.toLowerCase()).toContain('hoje');
  });

  it('overdue com juros/multa avisa sobre encargos', () => {
    const t = boletoReminderEmail({
      kind: 'overdue',
      valorReais: '50,00',
      dueDateBR: '01/08/2026',
      bankSlipUrl: 'u',
      merchantName: 'Loja',
      hasInterestOrFine: true,
    });
    expect(t.subject.toLowerCase()).toContain('vencido');
    expect(t.html.toLowerCase()).toMatch(/juros|multa/);
  });

  it('overdue sem juros/multa não mostra aviso de encargos', () => {
    const t = boletoReminderEmail({
      kind: 'overdue',
      valorReais: '50,00',
      dueDateBR: '01/08/2026',
      bankSlipUrl: 'u',
      merchantName: 'Loja',
      hasInterestOrFine: false,
    });
    expect(t.subject.toLowerCase()).toContain('vencido');
    expect(t.html.toLowerCase()).not.toMatch(/juros|multa/);
  });
});
