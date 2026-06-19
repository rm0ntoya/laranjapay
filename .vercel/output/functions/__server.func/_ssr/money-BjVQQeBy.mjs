function centsToReais(cents) {
  return Math.round(cents) / 100;
}
function reaisToCents(reais) {
  if (!(reais >= 0) || !Number.isFinite(reais)) throw new Error("valor inválido");
  return Math.round(reais * 100);
}
export {
  centsToReais,
  reaisToCents
};
