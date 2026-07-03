// src/services/broadcast-optout.ts
//
// Opt-out de broadcast em massa (Plano 2b, Task 5 — LGPD). Duas operações:
//  - unsubscribeEmail: usada pela rota pública `/unsubscribe/:token` (link do
//    rodapé de todo email de broadcast) — desativa só o canal email.
//  - setBroadcastOptOut: usada pelo toggle único "receber comunicados da
//    LaranjaPay" em app.config.seguranca.tsx — liga/desliga os dois canais juntos.
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';

/** Marca `opted_out_email = true` pro usuário. Idempotente por natureza (é um
 *  UPDATE, não um INSERT) — chamar de novo, inclusive num userId inexistente
 *  (token forjado/de usuário já removido), nunca lança erro. */
export async function unsubscribeEmail(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ optedOutEmail: true }).where(eq(users.id, userId));
}

/** Liga/desliga os dois canais de broadcast juntos (whatsapp + email) — usado pelo
 *  toggle único de perfil, não pela rota pública de descadastro por email. */
export async function setBroadcastOptOut(db: DB, userId: string, optedOut: boolean): Promise<void> {
  await db.update(users)
    .set({ optedOutWhatsapp: optedOut, optedOutEmail: optedOut })
    .where(eq(users.id, userId));
}

/** Deriva o estado do toggle único "receber comunicados da LaranjaPay" a partir dos
 *  dois flags independentes: só é `true` quando NENHUM canal está opted-out. Se o
 *  usuário descadastrou só o email (via link no rodapé), o toggle já aparece
 *  desligado — ligar de novo reativa os dois juntos (setBroadcastOptOut). */
export function computeReceberComunicados(optedOutWhatsapp: boolean, optedOutEmail: boolean): boolean {
  return !(optedOutWhatsapp || optedOutEmail);
}
