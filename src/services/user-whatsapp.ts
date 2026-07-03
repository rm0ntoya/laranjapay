import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { userWhatsappNumbers } from '@/db/schema';

const PLATFORM_SESSION_ID = 'platform';

function sessionIdFor(userId: string): string {
  return `u-${userId}`;
}

function serviceUrl(): string {
  const url = process.env.WHATSAPP_SERVICE_URL;
  if (!url) throw new Error('WHATSAPP_SERVICE_URL não configurada');
  return url;
}

function serviceHeaders(): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
  };
}

/** Cria (ou reaproveita) a linha `user_whatsapp_numbers` do usuário com status
 *  `pending` e dispara a criação da sessão no serviço EC2 (`POST /sessions`).
 *  Idempotente: se já existir sessão, apenas repete o POST pro EC2 (ex.: usuário
 *  perdeu o QR code e pediu pra reconectar).
 *
 *  DELETE best-effort ANTES do POST: o Baileys guarda credenciais em disco no
 *  EC2 mesmo depois de a sessão sair da memória (ex.: restart do serviço, ou o
 *  WhatsApp derrubando o dispositivo do lado dele — "device_removed"). Sem o
 *  DELETE, um POST /sessions nessas condições tenta reconectar com credencial
 *  já inválida e nunca chega a "qr_pending" — o botão "reconectar" trava com
 *  "qr indisponível" (bug real encontrado e corrigido em 2026-07-03). O DELETE
 *  é seguro mesmo se a sessão não existir no EC2 (responde 200 igual). */
export async function iniciarConexaoWhatsapp(db: DB, userId: string): Promise<{ sessionId: string }> {
  const sessionId = sessionIdFor(userId);

  const [existing] = await db.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, userId));
  if (!existing) {
    await db.insert(userWhatsappNumbers).values({
      userId,
      sessionId,
      status: 'pending',
    });
  } else if (existing.status !== 'connected') {
    await db.update(userWhatsappNumbers)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(eq(userWhatsappNumbers.userId, userId));
  }

  await fetch(`${serviceUrl()}/sessions/${sessionId}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  }).catch(() => {});

  const res = await fetch(`${serviceUrl()}/sessions`, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify({ sessionId }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }

  return { sessionId };
}

/** Consulta o status atual da sessão no EC2 (`GET /sessions/:id/status`) e
 *  sincroniza a coluna `status` local. Na primeira transição pra `connected`,
 *  grava `connectedAt`. */
export async function statusConexaoWhatsapp(db: DB, userId: string): Promise<{ status: string; phoneDisplay: string | null }> {
  const [row] = await db.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, userId));
  if (!row) return { status: 'not_found', phoneDisplay: null };

  const res = await fetch(`${serviceUrl()}/sessions/${row.sessionId}/status`, {
    method: 'GET',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }

  const data = (await res.json()) as { status: string };
  const remoteStatus = data.status;

  if (remoteStatus !== row.status) {
    const isFirstConnect = remoteStatus === 'connected' && row.status !== 'connected';
    await db.update(userWhatsappNumbers)
      .set({
        status: remoteStatus,
        updatedAt: new Date(),
        ...(isFirstConnect ? { connectedAt: new Date() } : {}),
      })
      .where(eq(userWhatsappNumbers.userId, userId));
  }

  return { status: remoteStatus, phoneDisplay: row.phoneDisplay };
}

/** Encerra a sessão no EC2 (`DELETE /sessions/:id`) e marca `disconnected` local. */
export async function desconectarWhatsapp(db: DB, userId: string): Promise<void> {
  const [row] = await db.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, userId));
  if (!row) return;

  const res = await fetch(`${serviceUrl()}/sessions/${row.sessionId}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }

  await db.update(userWhatsappNumbers)
    .set({ status: 'disconnected', updatedAt: new Date() })
    .where(eq(userWhatsappNumbers.userId, userId));
}

/** Decide qual sessão usar pra enviar uma mensagem: a do próprio usuário
 *  (`u-<userId>`) se ele tiver número próprio conectado, senão a sessão
 *  compartilhada da plataforma (`platform`). Não faz chamada de rede — usa
 *  apenas o status já sincronizado em `user_whatsapp_numbers`. */
export async function resolverSessaoEnvio(db: DB, userId: string): Promise<{ sessionId: string; ownNumber: boolean }> {
  const [row] = await db.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, userId));
  if (row && row.status === 'connected') {
    return { sessionId: row.sessionId, ownNumber: true };
  }
  return { sessionId: PLATFORM_SESSION_ID, ownNumber: false };
}
