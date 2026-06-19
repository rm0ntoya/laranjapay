import { describe, it, expect } from 'vitest';
import { verificationEmail, passwordResetEmail } from '@/lib/email/templates';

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
});
