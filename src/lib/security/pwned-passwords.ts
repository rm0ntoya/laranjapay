import { createHash } from 'node:crypto';

/**
 * Verifica se a senha já apareceu em vazamentos de dados conhecidos, via
 * k-anonimato da API Pwned Passwords (haveibeenpwned.com/API/v3#PwnedPasswords).
 * Só os 5 primeiros caracteres do hash SHA-1 saem do servidor — a senha em si
 * (nem o hash completo) nunca trafega pra fora. Fail-open: se a API estiver
 * fora do ar ou a consulta falhar, não bloqueia o cadastro (log e segue).
 */
export async function isPasswordPwned(password: string): Promise<boolean> {
  // Em teste (vitest seta VITEST=true automaticamente): nunca bate na rede de
  // verdade — senhas de teste comuns (ex.: "senha1234") apareceriam no dataset
  // de vazamentos e quebrariam a suíte por um motivo alheio ao que o teste
  // está verificando. Testes dedicados de isPasswordPwned devem mockar fetch.
  if (process.env.VITEST) return false;
  try {
    const sha1 = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);

    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return false;

    const text = await res.text();
    for (const line of text.split('\n')) {
      const [lineSuffix, countStr] = line.trim().split(':');
      if (lineSuffix === suffix) {
        return Number(countStr) > 0;
      }
    }
    return false;
  } catch (err) {
    console.error('[pwned-passwords] falha ao consultar API, seguindo sem bloquear cadastro', String(err));
    return false;
  }
}

export type PasswordStrength = 'fraca' | 'media' | 'forte';

/** Heurística simples de força de senha (comprimento + variedade de caracteres). */
export function avaliarForcaSenha(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;
  if (score <= 2) return 'fraca';
  if (score <= 3) return 'media';
  return 'forte';
}
