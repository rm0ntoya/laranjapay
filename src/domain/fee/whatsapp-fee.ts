export interface WhatsappFeeRates {
  platformNumberPercentBps: number;
  platformNumberFixedCents: number;
  ownNumberPercentBps: number;
  ownNumberFixedCents: number;
}

/** Calcula o fee ADICIONAL (em cents) cobrado por cima do fee normal de cash-in,
 *  aplicado quando a cobrança foi enviada por WhatsApp. Usa o par platform_* ou
 *  own_* conforme a origem do número (`ownNumber`). Percentual arredondado pra baixo.
 *
 *  Função pura sem import de banco — pode ser usada tanto no servidor quanto direto
 *  em componente client (ex.: prévia ao vivo no admin), sem puxar drizzle/postgres
 *  pro bundle do navegador. */
export function aplicarFeeWhatsapp(baseCents: number, cfg: WhatsappFeeRates, ownNumber: boolean): number {
  const percentBps = ownNumber ? cfg.ownNumberPercentBps : cfg.platformNumberPercentBps;
  const fixedCents = ownNumber ? cfg.ownNumberFixedCents : cfg.platformNumberFixedCents;
  return Math.floor((percentBps * baseCents) / 10000) + fixedCents;
}
