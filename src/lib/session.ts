import { sealData, unsealData } from 'iron-session';

/** Modo da sessão. 'app' = PWA instalado na tela inicial (standalone): TTL fixo de 90 dias,
 *  ignora a preferência de logout automático. 'web' = navegador: TTL vem da preferência do
 *  usuário (`users.auto_logout_enabled` / `auto_logout_minutes`). */
export type SessionMode = 'app' | 'web';

export interface SessionData {
  userId?: string;
  mode?: SessionMode;
  /** TTL em segundos com que esta sessão foi selada. */
  ttl?: number;
  /** epoch em segundos da última renovação — base da guarda de escrita do middleware. */
  renewedAt?: number;
  /** Impersonação de suporte: id do ADMIN real por trás desta sessão. Quando presente,
   *  `userId` é o usuário sendo visualizado e todo o app se comporta como ele. Guardar o
   *  admin aqui é o que permite voltar (`pararImpersonation`) e o que registra, em auditoria,
   *  quem de fato agiu. Ver src/lib/api/admin-impersonate.functions.ts. */
  impersonatorId?: string;
}

const COOKIE = 'ultrapay_session';

/** Impersonação é sessão de suporte: curta de propósito. Um admin que esquece a aba aberta
 *  não deve continuar dentro da conta alheia no dia seguinte. */
export const IMPERSONATION_TTL = 60 * 60; // 1 hora

/** TTL de quem não escolheu nada. 8h — o valor fixo que a sessão tinha antes desta feature,
 *  mantido como default para não mudar o comportamento de ninguém no deploy. */
export const DEFAULT_WEB_TTL = 60 * 60 * 8;
/** PWA instalado: 90 dias deslizantes. Também é o teto de qualquer sessão. */
export const APP_TTL = 60 * 60 * 24 * 90;

export const MIN_AUTO_LOGOUT_MINUTES = 5;
export const MAX_AUTO_LOGOUT_MINUTES = 30 * 24 * 60; // 30 dias

/** Só re-sela o cookie depois de passados 5% do TTL desde a última renovação. Sem isso,
 *  toda chamada de server fn emitiria um `Set-Cookie`. */
const RENEW_THRESHOLD = 0.05;

function password(): string {
  const p = process.env.SESSION_SECRET;
  if (!p || p.length < 32) throw new Error('SESSION_SECRET ausente ou < 32 chars');
  return p;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Converte a preferência do usuário em TTL do cookie, em segundos.
 *
 *  Atenção à diferença entre as duas coisas que expiram:
 *  - o **timer do cliente** (useIdleTimeout) desloga exatamente em `minutes` de inatividade;
 *  - o **cookie** é a sessão de verdade, e não pode ser mais curto que o TTL histórico de 8h,
 *    senão quem usa "lembrar de mim" (que desliga só o timer do cliente) passaria a ser
 *    deslogado em 5 minutos pelo servidor — regressão silenciosa.
 *
 *  Por isso o piso de `DEFAULT_WEB_TTL`. Quando o usuário escolhe um tempo maior que 8h, o
 *  cookie acompanha. Toggle desligado = sessão longa igual à do app, que é o que "não quero
 *  logout automático" significa. */
export function ttlFromPreferencia(enabled: boolean, minutes: number): number {
  if (!enabled) return APP_TTL;
  const clamped = Math.min(Math.max(minutes, MIN_AUTO_LOGOUT_MINUTES), MAX_AUTO_LOGOUT_MINUTES);
  return Math.min(Math.max(clamped * 60, DEFAULT_WEB_TTL), APP_TTL);
}

/** Preenche os campos ausentes de uma sessão legada (selada antes desta feature): sem
 *  `mode`/`ttl` ela é lida como navegador com o TTL antigo de 8h, e o middleware a renova
 *  no primeiro request. Nenhum usuário logado é derrubado pelo deploy. */
export function normalizeSession(data: SessionData): { mode: SessionMode; ttl: number; renewedAt: number } {
  const mode: SessionMode = data.mode === 'app' ? 'app' : 'web';
  const ttlBruto = typeof data.ttl === 'number' && data.ttl > 0 ? data.ttl : DEFAULT_WEB_TTL;
  return {
    mode,
    ttl: Math.min(ttlBruto, APP_TTL),
    renewedAt: typeof data.renewedAt === 'number' ? data.renewedAt : 0,
  };
}

export async function sealSession(data: SessionData): Promise<string> {
  const { ttl } = normalizeSession(data);
  return sealData(data, { password: password(), ttl });
}

/** O prazo de validade é o `exp` embutido no próprio token pelo iron no momento do seal —
 *  por isso o unseal não precisa (nem deve) saber o TTL de cada sessão. */
export async function unsealSession(sealed: string | undefined): Promise<SessionData> {
  if (!sealed) return {};
  try {
    return (await unsealData<SessionData>(sealed, { password: password() })) ?? {};
  } catch {
    return {};
  }
}

export async function getSession(): Promise<SessionData> {
  const { getCookie } = await import('@tanstack/react-start/server');
  return unsealSession(getCookie(COOKIE));
}

export async function getUserId(): Promise<string | undefined> {
  return (await getSession()).userId;
}

export async function requireUserId(): Promise<string> {
  const id = await getUserId();
  if (!id) throw new Error('UNAUTHENTICATED');
  return id;
}

async function writeCookie(data: SessionData, ttl: number): Promise<void> {
  const { setCookie } = await import('@tanstack/react-start/server');
  setCookie(COOKIE, await sealSession(data), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ttl,
  });
}

export interface SetSessionOptions {
  mode?: SessionMode;
  /** Só usado quando `mode` é 'web'; o app usa sempre APP_TTL. */
  ttlSeconds?: number;
}

export async function setSession(userId: string, opts: SetSessionOptions = {}): Promise<void> {
  const mode = opts.mode ?? 'web';
  const ttl = mode === 'app' ? APP_TTL : Math.min(opts.ttlSeconds ?? DEFAULT_WEB_TTL, APP_TTL);
  await writeCookie({ userId, mode, ttl, renewedAt: nowSeconds() }, ttl);
}

/** Renovação deslizante: estende a sessão pelo TTL cheio a partir de agora. Chamada pelo
 *  `authMiddleware` em todo server fn autenticado, então inatividade real (nenhum request)
 *  é o que faz a sessão expirar. Devolve `true` quando de fato reescreveu o cookie. */
export async function renewSessionIfStale(): Promise<boolean> {
  const data = await getSession();
  if (!data.userId) return false;

  const { mode, ttl, renewedAt } = normalizeSession(data);
  const agora = nowSeconds();
  const precisa = agora - renewedAt > ttl * RENEW_THRESHOLD;
  if (!precisa) return false;

  // `impersonatorId` tem que sobreviver à renovação: perdê-lo deixaria o admin preso dentro
  // da conta do usuário, sem caminho de volta e sem rastro de quem está agindo.
  await writeCookie(
    { userId: data.userId, mode, ttl, renewedAt: agora, impersonatorId: data.impersonatorId },
    ttl,
  );
  return true;
}

/** Reescreve a sessão atual com outro modo e/ou TTL, preservando o usuário logado. Usada
 *  quando o cliente informa que está rodando como PWA e quando o usuário muda a preferência
 *  de logout automático — nos dois casos a mudança vale já na mesma resposta. */
export async function updateSession(patch: SetSessionOptions): Promise<SessionData | null> {
  const data = await getSession();
  if (!data.userId) return null;

  // Sessão de suporte é intocável por preferência de usuário: `touchSessionFn` roda no
  // carregamento do shell e aplicaria aqui o TTL do usuário impersonado (piso de 8h), ou até
  // o modo 'app' de 90 dias — transformando 1 hora de suporte numa sessão longa dentro da
  // conta alheia. Só renova o prazo, mantendo modo, TTL e o vínculo com o admin.
  if (data.impersonatorId) {
    const nova: SessionData = {
      userId: data.userId, mode: 'web', ttl: IMPERSONATION_TTL,
      renewedAt: nowSeconds(), impersonatorId: data.impersonatorId,
    };
    await writeCookie(nova, IMPERSONATION_TTL);
    return nova;
  }

  const atual = normalizeSession(data);
  const mode = patch.mode ?? atual.mode;
  const ttl = mode === 'app' ? APP_TTL : Math.min(patch.ttlSeconds ?? atual.ttl, APP_TTL);
  const nova: SessionData = {
    userId: data.userId, mode, ttl, renewedAt: nowSeconds(), impersonatorId: undefined,
  };
  await writeCookie(nova, ttl);
  return nova;
}

/** Entra na conta de `userId` mantendo registrado quem é o admin por trás. TTL curto e modo
 *  sempre 'web': impersonação nunca vira sessão longa de PWA. */
export async function startImpersonation(userId: string, adminUserId: string): Promise<void> {
  await writeCookie(
    { userId, mode: 'web', ttl: IMPERSONATION_TTL, renewedAt: nowSeconds(), impersonatorId: adminUserId },
    IMPERSONATION_TTL,
  );
}

/** Volta para a sessão do admin. Devolve o id do admin restaurado, ou null se a sessão atual
 *  não era uma impersonação. */
export async function stopImpersonation(): Promise<string | null> {
  const data = await getSession();
  if (!data.impersonatorId) return null;
  await writeCookie(
    { userId: data.impersonatorId, mode: 'web', ttl: DEFAULT_WEB_TTL, renewedAt: nowSeconds() },
    DEFAULT_WEB_TTL,
  );
  return data.impersonatorId;
}

export async function clearSession(): Promise<void> {
  const { deleteCookie } = await import('@tanstack/react-start/server');
  deleteCookie(COOKIE);
}
