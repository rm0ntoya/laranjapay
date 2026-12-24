import { sql } from 'drizzle-orm';
import type { DB } from '@/db/client';

export const DICT_USER_DAILY_LIMIT = 30;

/** Claim atômico de 1 consulta DICT no dia corrente pro usuário (limite 30/dia — ver
 *  dict-user-quota.ts). INSERT...ON CONFLICT com UPDATE condicional (WHERE count < limit):
 *  sem lock distribuído, seguro sob concorrência serverless (mesmo padrão de
 *  tryClaimDictSlot em pix-dict-lookup.ts). Retorna false quando o limite já foi batido —
 *  não lança, caller decide a mensagem pro usuário. */
export async function tryClaimUserDictQuota(db: DB, userId: string): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO dict_user_daily_quota (user_id, date, count)
    VALUES (${userId}, CURRENT_DATE, 1)
    ON CONFLICT (user_id, date) DO UPDATE SET
      count = dict_user_daily_quota.count + 1
    WHERE dict_user_daily_quota.count < ${DICT_USER_DAILY_LIMIT}
    RETURNING count
  `) as unknown as Array<{ count: number }>;
  return rows.length > 0;
}

/** Quantas consultas o usuário já usou hoje (pra exibir "12/30 hoje" na UI). Não conta
 *  como consulta — só leitura. */
export async function getUserDictQuotaUsedToday(db: DB, userId: string): Promise<number> {
  const rows = await db.execute(sql`
    SELECT count FROM dict_user_daily_quota
    WHERE user_id = ${userId} AND date = CURRENT_DATE
  `) as unknown as Array<{ count: number }>;
  return rows[0]?.count ?? 0;
}
