import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const signupFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email: z.string().email(),
      cpf: z.string(),
      password: z.string().min(8),
      username: z.string(),
      fullName: z.string().max(140).optional(),
      whatsapp: z.string().max(30).optional(),
      ramoAtuacao: z.string().max(80).optional(),
      site: z.string().max(200).optional(),
      aceiteTermos: z.literal(true),
      referralCode: z.string().max(40).optional(),
      // true = rodando como PWA instalado na tela inicial; sessão de 90 dias em vez do TTL
      // do navegador. Detectado no cliente por display-mode/navigator.standalone.
      standalone: z.boolean().optional(),
      // client_id do GA4 (cookie _ga). Guardado em users para que a primeira
      // venda, disparada no webhook, se ligue à visita original da landing.
      gaClientId: z.string().max(64).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRequestHeaders } = await import("@tanstack/react-start/server");
    const { checkRateLimit, clientIpFrom } = await import("@/lib/server/rate-limit");
    const { DomainError } = await import("@/lib/errors");
    const ip = clientIpFrom(getRequestHeaders());
    if (!checkRateLimit(`signup:${ip}`, { limit: 5, windowMs: 60_000 })) {
      throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
    }

    const { getDb } = await import("@/lib/server/db.server");
    const { signup } = await import("@/services/auth");
    const { setSession } = await import("@/lib/session");
    const { aceiteTermos, referralCode, standalone, ...signupData } = data;
    const u = await signup(getDb(), signupData);

    try {
      const { getCookie, deleteCookie } = await import("@tanstack/react-start/server");
      const { resolverAtribuicao } = await import("@/services/affiliate");
      const rawCookie = getCookie("lp_ref");
      let cookieCode: string | undefined;
      if (rawCookie) {
        try {
          const parsed = JSON.parse(rawCookie) as { code?: string };
          cookieCode = parsed?.code;
        } catch {
          cookieCode = undefined;
        }
      }
      await resolverAtribuicao(getDb(), {
        newUserId: u.id,
        newUserEmail: u.email,
        newUserCpf: u.cpf,
        manualCode: referralCode,
        cookieCode,
        sourceClickId: undefined,
      });
      deleteCookie("lp_ref");
    } catch (err) {
      console.error("[signup] falha ao resolver atribuição de afiliado", String(err));
    }

    // Conta nova nasce com a preferência default (logout automático ligado, 8h), então aqui
    // basta escolher entre o modo app e o TTL padrão do navegador.
    await setSession(u.id, standalone ? { mode: "app" } : { mode: "web" });
    try {
      const { requestEmailCode } = await import("@/services/verification");
      const { sendVerificationEmail } = await import("@/lib/email/send");
      const { code } = await requestEmailCode(getDb(), u.id);
      await sendVerificationEmail(u.email, code);
    } catch (err) {
      console.error("[signup] falha ao enviar email de verificação", String(err));
    }
    return { ok: true as const, userId: u.id };
  });

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      identifier: z.string().min(1),
      password: z.string(),
      // ver comentário em signupFn: PWA instalado ganha sessão longa.
      standalone: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRequestHeaders } = await import("@tanstack/react-start/server");
    const { checkRateLimit, clientIpFrom } = await import("@/lib/server/rate-limit");
    const { DomainError } = await import("@/lib/errors");
    const headers = getRequestHeaders();
    const ip = clientIpFrom(headers);
    const userAgent = String((headers as unknown as Record<string, string | undefined>)['user-agent'] ?? '');
    if (!checkRateLimit(`login:${ip}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
    }

    const { getDb } = await import("@/lib/server/db.server");
    const { login } = await import("@/services/auth");
    const { setSession } = await import("@/lib/session");
    const { recordLoginEvent } = await import("@/services/admin/login-events");
    const db = getDb();
    const u = await login(db, data.identifier, data.password);
    // best-effort: registrar o evento nunca pode quebrar o login (ex.: tabela ainda não migrada).
    try {
      await recordLoginEvent(db, { userId: u?.id ?? null, identifier: data.identifier, ip, userAgent, success: !!u });
    } catch (err) {
      console.error('[login] recordLoginEvent falhou', String(err));
    }
    if (!u) return { ok: false as const };
    if (data.standalone) {
      await setSession(u.id, { mode: "app" });
    } else {
      const { ttlFromPreferencia } = await import("@/lib/session");
      await setSession(u.id, {
        mode: "web",
        ttlSeconds: ttlFromPreferencia(u.autoLogoutEnabled, u.autoLogoutMinutes),
      });
    }

    // Alerta de login por email (segurança) — geolocalização via ipinfo, best-effort:
    // nunca pode atrasar/quebrar o login se a API externa ou o SMTP falharem.
    try {
      const { lookupGeo } = await import("@/lib/geo/ipinfo");
      const { sendLoginAlertEmail } = await import("@/lib/email/send");
      const geo = await lookupGeo(ip !== "unknown" ? ip : null);
      const nome = u.fullName ?? u.username ?? u.email.split("@")[0];
      await sendLoginAlertEmail(u.email, nome, {
        ip: ip !== "unknown" ? ip : null,
        country: geo?.country ?? null,
        countryCode: geo?.countryCode ?? null,
        userAgent: userAgent || null,
        when: new Date(),
      });
    } catch (err) {
      console.error('[login] sendLoginAlertEmail falhou', String(err));
    }

    return { ok: true as const, userId: u.id };
  });

/** Feedback em tempo real no cadastro: força da senha + já vazou em algum
 *  banco de dados conhecido (Pwned Passwords). Rate-limitado por IP pra não
 *  virar oráculo de força-bruta contra a API externa. */
export const avaliarSenhaFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const { getRequestHeaders } = await import("@tanstack/react-start/server");
    const { checkRateLimit, clientIpFrom } = await import("@/lib/server/rate-limit");
    const ip = clientIpFrom(getRequestHeaders());
    if (!checkRateLimit(`avaliar-senha:${ip}`, { limit: 20, windowMs: 60_000 })) {
      return { forca: "media" as const, vazada: false };
    }
    const { avaliarForcaSenha, isPasswordPwned } = await import("@/lib/security/pwned-passwords");
    const [forca, vazada] = await Promise.all([
      Promise.resolve(avaliarForcaSenha(data.password)),
      isPasswordPwned(data.password),
    ]);
    return { forca, vazada };
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { clearSession } = await import("@/lib/session");
  await clearSession();
  return { ok: true as const };
});

export const getUserIdFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getUserId } = await import("@/lib/session");
  const userId = (await getUserId()) ?? null;
  if (!userId) return { userId: null, kycStatus: null as string | null, emailVerified: false, kycApproved: false };

  // kycStatus resolvido no servidor — base do gate de acesso ao /app.
  const { getDb } = await import("@/lib/server/db.server");
  const { users } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const { isKycEnabled } = await import("@/services/platform-settings");
  const db = getDb();
  const [[u], kycEnabled] = await Promise.all([
    db.select({ kycStatus: users.kycStatus, emailVerified: users.emailVerified }).from(users).where(eq(users.id, userId)),
    isKycEnabled(db),
  ]);
  const kycStatus = (u?.kycStatus ?? null) as string | null;
  // KYC globalmente desativado (admin.configuracoes) libera acesso mesmo sem
  // verificação aprovada — mesma regra já usada em getVerificationStatusFn.
  return { userId, kycStatus, emailVerified: !!u?.emailVerified, kycApproved: !kycEnabled || kycStatus === "approved" };
});
