const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const formatBRL = (n: number): string => brlFormatter.format(n);

export const formatClock = (secs: number): string => {
  const clamped = Math.max(0, Math.round(secs));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${pad(m)}:${pad(s)}`;
};
