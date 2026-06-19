import { DomainError } from '@/lib/errors';

export interface VerifiableUser {
  emailVerified: boolean;
  kycStatus: 'pending' | 'in_review' | 'approved' | 'rejected';
}

export function isFullyVerified(u: VerifiableUser): boolean {
  return u.emailVerified === true && u.kycStatus === 'approved';
}

export function requireVerified(u: VerifiableUser): void {
  if (!isFullyVerified(u)) {
    throw new DomainError('Verifique seu email e documentos para usar esta ação.', 'NOT_VERIFIED');
  }
}
