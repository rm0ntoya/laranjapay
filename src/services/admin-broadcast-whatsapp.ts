/** Sessão WhatsApp fixa `admin-broadcast` no serviço EC2 (Baileys), usada pro
 *  envio em massa admin (Plano 2b). Diferente da sessão por usuário
 *  (`u-<userId>`, ver `services/user-whatsapp.ts`), aqui o sessionId é fixo e
 *  conhecido de antemão — não há necessidade de tabela própria no Postgres
 *  pra mapear usuário -> sessão. O status "vivo" sempre vem direto do EC2,
 *  sem cache local. */

export const ADMIN_BROADCAST_SESSION_ID = 'admin-broadcast';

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

/** Cria (ou reaproveita) a sessão `admin-broadcast` no serviço EC2
 *  (`POST /sessions`). Idempotente: se a sessão já existir no Map do EC2, o
 *  serviço apenas retorna ok — seguro chamar de novo se o admin perdeu o QR
 *  e pediu pra reconectar.
 *
 *  DELETE best-effort ANTES do POST: mesmo raciocínio de
 *  `iniciarConexaoWhatsapp` em user-whatsapp.ts — credencial órfã em disco no
 *  EC2 (restart do serviço, ou "device_removed" do lado do WhatsApp) trava o
 *  reconectar em "qr indisponível" sem isso. DELETE é seguro mesmo se a
 *  sessão não existir (responde 200 igual). */
export async function iniciarSessaoBroadcast(): Promise<{ sessionId: string }> {
  await fetch(`${serviceUrl()}/sessions/${ADMIN_BROADCAST_SESSION_ID}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  }).catch(() => {});

  const res = await fetch(`${serviceUrl()}/sessions`, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify({ sessionId: ADMIN_BROADCAST_SESSION_ID }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }

  return { sessionId: ADMIN_BROADCAST_SESSION_ID };
}

/** Consulta o status atual da sessão no EC2 (`GET /sessions/:id/status`).
 *  Sem sincronização com Postgres — não existe linha local pra essa sessão. */
export async function statusSessaoBroadcast(): Promise<{ status: string }> {
  const res = await fetch(`${serviceUrl()}/sessions/${ADMIN_BROADCAST_SESSION_ID}/status`, {
    method: 'GET',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }

  const data = (await res.json()) as { status: string };
  return { status: data.status };
}

/** Encerra a sessão no EC2 (`DELETE /sessions/:id`). */
export async function desconectarSessaoBroadcast(): Promise<void> {
  const res = await fetch(`${serviceUrl()}/sessions/${ADMIN_BROADCAST_SESSION_ID}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }
}
