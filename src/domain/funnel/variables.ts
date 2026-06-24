// src/domain/funnel/variables.ts
export function saudacao(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Substitui {chave} por vars[chave]; chave ausente vira string vazia. Aceita chaves com ponto: {bot.nome}. */
export function renderVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([\w.]+)\}/g, (_, key: string) => vars[key] ?? '');
}
