import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';

/** Atualiza campos de perfil do usuário (avatar, whatsapp). Só grava os campos informados
 *  (undefined = não altera) — permite chamadas parciais tanto do upload de avatar quanto
 *  da edição de WhatsApp em app.config.seguranca. */
export async function atualizarPerfil(
  db: DB,
  userId: string,
  args: { avatarAssetId?: string; whatsapp?: string },
): Promise<void> {
  const set: { avatarAssetId?: string; whatsapp?: string } = {};
  if (args.avatarAssetId !== undefined) set.avatarAssetId = args.avatarAssetId;
  if (args.whatsapp !== undefined) set.whatsapp = args.whatsapp;
  if (Object.keys(set).length === 0) return;
  await db.update(users).set(set).where(eq(users.id, userId));
}
