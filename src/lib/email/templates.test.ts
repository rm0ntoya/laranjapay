import { describe, it, expect } from 'vitest';
import { verificationEmail, passwordResetEmail, welcomeEmail, transferReceivedEmail, accountDeactivatedEmail } from '@/lib/email/templates';

describe('templates', () => {
  it('verificationEmail inclui o código e o assunto', () => {
    const t = verificationEmail('123456');
    expect(t.subject).toMatch(/verifi/i);
    expect(t.html).toContain('123456');
    expect(t.html).toContain('LaranjaPay');
  });
  it('passwordResetEmail inclui o código', () => {
    const t = passwordResetEmail('654321');
    expect(t.subject).toMatch(/senha/i);
    expect(t.html).toContain('654321');
  });
  it('welcomeEmail inclui o nome e CTA de acesso', () => {
    const t = welcomeEmail('Maria Souza');
    expect(t.subject).toMatch(/bem-vind/i);
    expect(t.html).toContain('Maria Souza');
    expect(t.html).toContain('/app');
  });
  it('transferReceivedEmail inclui o nome, valor formatado e contraparte', () => {
    const t = transferReceivedEmail('João Silva', 150.5, 'Maria Souza');
    expect(t.subject).toMatch(/pix/i);
    expect(t.html).toContain('João Silva');
    expect(t.html).toContain('150,50');
    expect(t.html).toContain('Maria Souza');
  });

  it('transferReceivedEmail funciona sem contraparte', () => {
    const t = transferReceivedEmail('João Silva', 20);
    expect(t.html).toContain('João Silva');
    expect(t.html).not.toContain('undefined');
  });

  it('accountDeactivatedEmail inclui o nome e o contato de suporte', () => {
    const t = accountDeactivatedEmail('Carlos Mendes');
    expect(t.subject).toMatch(/desativad/i);
    expect(t.html).toContain('Carlos Mendes');
    expect(t.html).toContain('suporte@laranja.site');
  });
});
