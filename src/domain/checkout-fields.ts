import { DomainError } from '@/lib/errors';
import { isValidCPF, normalizeCPF } from '@/domain/cpf';

export type FieldMode = 'off' | 'optional' | 'required';

export interface FieldModesInput {
  nameFieldMode: FieldMode;
  emailFieldMode: FieldMode;
  cpfFieldMode: FieldMode;
  hasDigitalDelivery?: boolean;
}

export interface EffectiveFieldModes {
  name: FieldMode;
  email: FieldMode;
  cpf: FieldMode;
}

/**
 * Modos efetivos de coleta. Isola a futura regra da spec 3 (entrega digital
 * força email para 'required') para que essa spec só precise alimentar
 * `hasDigitalDelivery` sem tocar em validação.
 */
export function effectiveFieldModes(link: FieldModesInput): EffectiveFieldModes {
  return {
    name: link.nameFieldMode,
    email: link.hasDigitalDelivery ? 'required' : link.emailFieldMode,
    cpf: link.cpfFieldMode,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CheckoutPayerInput {
  payerName?: string;
  payerEmail?: string;
  payerCpf?: string;
}

export interface ValidatedPayerFields {
  payerName: string | null;
  payerEmail: string | null;
  payerCpf: string | null;
}

/** Boundary autoritativo: campos 'off' são descartados mesmo se vierem preenchidos. */
export function validateCheckoutFields(modes: EffectiveFieldModes, input: CheckoutPayerInput): ValidatedPayerFields {
  const payerName = modes.name === 'off' ? null : (input.payerName?.trim() || null);
  if (modes.name === 'required' && !payerName) throw new DomainError('nome obrigatório', 'NAME_REQUIRED');

  const payerEmail = modes.email === 'off' ? null : (input.payerEmail?.trim() || null);
  if (modes.email === 'required' && !payerEmail) throw new DomainError('email obrigatório', 'EMAIL_REQUIRED');
  if (payerEmail && !EMAIL_RE.test(payerEmail)) throw new DomainError('email inválido', 'INVALID_EMAIL');

  const cpfRaw = modes.cpf === 'off' ? null : (input.payerCpf ? normalizeCPF(input.payerCpf) : null);
  if (modes.cpf === 'required' && !cpfRaw) throw new DomainError('CPF obrigatório', 'CPF_REQUIRED');
  if (cpfRaw && !isValidCPF(cpfRaw)) throw new DomainError('CPF inválido', 'INVALID_CPF');

  return { payerName, payerEmail, payerCpf: cpfRaw };
}
