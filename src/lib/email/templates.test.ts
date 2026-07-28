import { describe, it, expect } from 'vitest';
import { verificationEmail, passwordResetEmail, welcomeEmail, transferReceivedEmail, accountDeactivatedEmail, lovableCredentialEmail } from '@/lib/email/templates';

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

describe('lovableCredentialEmail', () => {
  it('traz email, senha, validade e link da extensão', () => {
    const t = lovableCredentialEmail({
      email: 'comprador@x.com', password: 'Segr3d0Forte',
      accessExpiresAt: new Date('2026-09-01T15:00:00Z'),
      extensionUrl: 'https://cdn/ext.zip', buyerName: 'João',
    });
    expect(t.html).toContain('comprador@x.com');
    expect(t.html).toContain('Segr3d0Forte');
    expect(t.html).toContain('01/09/2026');
    expect(t.html).toContain('https://cdn/ext.zip');
    expect(t.text).toContain('Segr3d0Forte');
  });

  it('mostra "Vitalício" quando não há expiração', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: 'https://cdn/ext.zip', buyerName: null,
    });
    expect(t.html).toContain('Vitalício');
  });

  it('avisa que o primeiro login trava o dispositivo', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: '', buyerName: null,
    });
    expect(t.html.toLowerCase()).toContain('primeiro');
    expect(t.html.toLowerCase()).toContain('dispositivo');
  });

  it('omite o botão quando não há URL de extensão configurada', () => {
    const t = lovableCredentialEmail({
      email: 'c@x.com', password: 'abc12345', accessExpiresAt: null,
      extensionUrl: '', buyerName: null,
    });
    expect(t.html).not.toContain('href=""');
  });
});
