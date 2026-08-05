// Réplica exata da aritmética de LinksSection em src/routes/app.lovable.tsx.
// Existe pra o número na tela do vídeo não poder divergir do produto: se a
// fórmula do produto mudar, este teste é o que falha.

export const FEE_BPS_PADRAO = 2000; // platform_settings.lovable_fee_bps

export const calcTaxa = (valorCents: number, feeBps: number = FEE_BPS_PADRAO) => {
  const taxaCents = Math.ceil((valorCents * feeBps) / 10000);
  const recebeCents = Math.max(valorCents - taxaCents, 0);
  return {taxaCents, recebeCents};
};
