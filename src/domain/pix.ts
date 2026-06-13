/** Mascara uma chave PIX para exibição (lista de contatos, extrato). Nunca usar o resultado para envio. */
export function maskPixKey(pixKey: string, pixKeyType: string): string {
  if (pixKeyType === 'email') {
    const at = pixKey.indexOf('@');
    if (at <= 0) return '*'.repeat(pixKey.length);
    const user = pixKey.slice(0, at);
    const domain = pixKey.slice(at + 1);
    return `${user.slice(0, 1)}${'*'.repeat(Math.max(user.length - 1, 1))}@${domain}`;
  }
  if (pixKey.length <= 4) return '*'.repeat(pixKey.length);
  return '*'.repeat(pixKey.length - 4) + pixKey.slice(-4);
}
