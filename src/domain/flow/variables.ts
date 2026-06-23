function lookup(path: string, vars: Record<string, unknown>): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, vars);
}

/** Interpola {{a.b.c}} a partir de `vars`. Chave inexistente vira string vazia. */
export function resolveVariables(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
    const v = lookup(path, vars);
    return v === undefined || v === null ? '' : String(v);
  });
}
