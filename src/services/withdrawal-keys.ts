import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixKeyType } from '@/lib/payments/types';
import { withdrawalPixKeys, type WithdrawalPixKey } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const PIX_KEY_TYPE_MAP: Record<string, PixKeyType> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'EMAIL', phone: 'PHONE', random: 'EVP',
};
const REQUIRE_DOC = new Set<PixKeyType>(['EMAIL', 'PHONE', 'EVP']);

export interface AddWithdrawalKeyInput {
  label?: string;
  pixKey: string;
  pixKeyType: string;
  recipientName: string;
  recipientDocument?: string;
}

export async function listWithdrawalKeys(db: DB, userId: string): Promise<WithdrawalPixKey[]> {
  return db.select().from(withdrawalPixKeys).where(eq(withdrawalPixKeys.userId, userId)).orderBy(withdrawalPixKeys.createdAt);
}

export async function addWithdrawalKey(db: DB, userId: string, input: AddWithdrawalKeyInput): Promise<WithdrawalPixKey> {
  const pixKey = input.pixKey.trim();
  const recipientName = input.recipientName.trim();
  if (!pixKey || !recipientName) {
    throw new DomainError('chave PIX e nome do recebedor são obrigatórios', 'INVALID_RECIPIENT');
  }
  const keyType = PIX_KEY_TYPE_MAP[input.pixKeyType];
  if (!keyType) throw new DomainError('tipo de chave PIX inválido', 'INVALID_PIX_KEY');
  const recipientDocument = input.recipientDocument?.replace(/\D/g, '') || undefined;
  if (REQUIRE_DOC.has(keyType) && !recipientDocument) {
    throw new DomainError('CPF/CNPJ do recebedor é obrigatório para esse tipo de chave', 'RECIPIENT_DOC_REQUIRED');
  }
  const [row] = await db.insert(withdrawalPixKeys).values({
    userId,
    label: input.label?.trim() || null,
    pixKey,
    pixKeyType: input.pixKeyType,
    recipientName,
    recipientDocument: recipientDocument ?? null,
  })
    .onConflictDoUpdate({
      target: [withdrawalPixKeys.userId, withdrawalPixKeys.pixKey],
      set: { label: input.label?.trim() || null, recipientName, recipientDocument: recipientDocument ?? null, pixKeyType: input.pixKeyType },
    })
    .returning();
  return row;
}

export async function removeWithdrawalKey(db: DB, userId: string, keyId: string): Promise<void> {
  await db.delete(withdrawalPixKeys).where(and(eq(withdrawalPixKeys.id, keyId), eq(withdrawalPixKeys.userId, userId)));
}
