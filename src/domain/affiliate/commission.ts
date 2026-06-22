export function calcularComissao(args: { clientFeeCents: number; supplierCostCents: number; commissionRateBps: number }): { marginCents: number; commissionCents: number } {
  const marginCents = args.clientFeeCents - args.supplierCostCents;
  if (marginCents <= 0) return { marginCents, commissionCents: 0 };
  const commissionCents = Math.floor((marginCents * args.commissionRateBps) / 10000);
  return { marginCents, commissionCents };
}
