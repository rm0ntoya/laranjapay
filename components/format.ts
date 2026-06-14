// components/format.ts — utilidades de formatação client-side da dashboard.
export { formatBRL } from '@/src/domain/money';

/** "agora", "há 5 min", "há 3 h", "há 2 d", senão dd/MM. Entrada: ISO string ou Date. */
export function tempoRelativo(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const diffMs = Date.now() - d.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias < 7) return `há ${dias} d`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** Mascara parcialmente uma chave PIX p/ exibição (e-mail, telefone, cpf, aleatória). */
export function maskPixKey(key: string | null | undefined): string {
  if (!key) return '—';
  if (key.includes('@')) {
    const [u, dom] = key.split('@');
    return `${u.slice(0, 2)}***@${dom}`;
  }
  const digits = key.replace(/\D/g, '');
  if (digits.length >= 11) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  if (key.length > 8) return `${key.slice(0, 4)}…${key.slice(-4)}`;
  return key;
}
