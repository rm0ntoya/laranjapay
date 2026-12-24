// ============================================================================
// Lovable Auth API - AWS Lambda (Function URL, payload v2.0)
//
// Uma conta pode ser acessada de qualquer dispositivo, e um dispositivo pode
// acessar qualquer conta — não há mais vínculo exclusivo entre os dois (era
// a regra antiga; removida a pedido, causava usuários travados sem saída).
// O device_id/fingerprint ainda são registrados por login, só que como
// informação de auditoria (login_attempts, devices.last_seen_at), nunca
// como trava de acesso.
// ============================================================================

import pg from 'pg';
import nodemailer from 'nodemailer';
import {
    randomBytes,
    randomUUID,
    randomInt,
    scrypt as scryptCb,
    timingSafeEqual,
    createHmac,
    createHash
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);

const SESSION_TTL_DAYS = 30;
const RESET_CODE_TTL_MINUTES = 15;

// ---------------------------------------------------------------------------
// E-mail (SMTP genérico via nodemailer — mesma variável de ambiente shape
// usada pelo LaranjaPay, SMTP_HOST/PORT/USER/PASS/FROM). Sem essas variáveis
// configuradas, os envios falham silenciosamente (best-effort, nunca derruba
// a rota que os disparou — ver comentários em cada chamada).
// ---------------------------------------------------------------------------

let mailTransport = null;

function getMailTransport() {
    if (mailTransport) return mailTransport;
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!host || !user || !pass) throw new Error('SMTP não configurado (SMTP_HOST/USER/PASS)');
    const port = Number(process.env.SMTP_PORT || 587);
    mailTransport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    return mailTransport;
}

function mailFrom() {
    return process.env.SMTP_FROM || 'Lovable Assistant <no-reply@laranja.site>';
}

function extensionDownloadUrl() {
    return process.env.EXTENSION_DOWNLOAD_URL || '';
}

/** E-mail de boas-vindas no cadastro: credencial (a senha que a pessoa acabou de
 *  escolher, para ela confirmar/anotar) + botão de download da extensão. */
async function sendWelcomeEmail(to, { name, password }) {
    const downloadUrl = extensionDownloadUrl();
    const saudacao = name ? `Olá, ${name}!` : 'Olá!';
    const botao = downloadUrl
        ? `<p style="margin:22px 0;"><a href="${downloadUrl}" style="background:#FF6A00;color:#050505;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none;display:inline-block;">Baixar a extensão</a></p>`
        : '';
    const html = `
        <div style="background:#050505;padding:32px 24px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#f5f2ee;">
            <h1 style="color:#FF8A1F;font-size:20px;margin:0 0 16px;">${saudacao}</h1>
            <p style="margin:0 0 16px;">Sua conta da extensão de créditos infinitos foi criada com sucesso.</p>
            <div style="background:#111;border:1px solid #2a2a2a;border-radius:12px;padding:16px;margin:8px 0;">
                <div style="color:#9a9a9a;font-size:12px;">E-mail</div>
                <div style="color:#fff;font-size:16px;font-weight:600;">${to}</div>
                <div style="color:#9a9a9a;font-size:12px;margin-top:12px;">Senha</div>
                <div style="color:#FF6A00;font-size:16px;font-weight:700;font-family:monospace;">${password}</div>
            </div>
            ${botao}
            <p style="margin-top:20px;font-size:13px;color:#9a9a9a;">Guarde este e-mail — se esquecer a senha, use "Esqueci minha senha" na tela de login.</p>
        </div>`;
    const text = `${saudacao}\n\nSua conta foi criada.\n\nE-mail: ${to}\nSenha: ${password}\n${downloadUrl ? `\nBaixar a extensão: ${downloadUrl}\n` : ''}`;
    await getMailTransport().sendMail({ from: mailFrom(), to, subject: 'Sua conta foi criada — Lovable Assistant', html, text });
}

/** E-mail de redefinição de senha: código numérico de 6 dígitos, válido por
 *  RESET_CODE_TTL_MINUTES. Nunca revela se o e-mail existe ou não (isso é
 *  responsabilidade do caller — esta função só entrega quando chamada). */
async function sendResetCodeEmail(to, code) {
    const html = `
        <div style="background:#050505;padding:32px 24px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#f5f2ee;">
            <h1 style="color:#FF8A1F;font-size:20px;margin:0 0 16px;">Redefinir senha</h1>
            <p style="margin:0 0 16px;">Use o código abaixo para redefinir a senha da sua conta. Ele vale por ${RESET_CODE_TTL_MINUTES} minutos.</p>
            <div style="background:#111;border:1px solid #2a2a2a;border-radius:12px;padding:20px;text-align:center;margin:8px 0;">
                <div style="color:#FF6A00;font-size:32px;font-weight:700;letter-spacing:0.15em;font-family:monospace;">${code}</div>
            </div>
            <p style="margin-top:20px;font-size:13px;color:#9a9a9a;">Se você não pediu essa redefinição, ignore este e-mail — sua senha continua a mesma.</p>
        </div>`;
    const text = `Código de redefinição de senha: ${code} (vale por ${RESET_CODE_TTL_MINUTES} minutos). Se você não pediu isso, ignore este e-mail.`;
    await getMailTransport().sendMail({ from: mailFrom(), to, subject: 'Código para redefinir sua senha', html, text });
}

// ---------------------------------------------------------------------------
// Pool de conexão (reaproveitado entre invocações no mesmo container)
// ---------------------------------------------------------------------------

const pool = new pg.Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: { rejectUnauthorized: false },
    max: 2,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000
});

let schemaReady = false;

async function ensureSchema() {
    if (schemaReady) return;
    const sql = `
        CREATE EXTENSION IF NOT EXISTS pgcrypto;
        CREATE EXTENSION IF NOT EXISTS citext;

        CREATE TABLE IF NOT EXISTS users (
            id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            email             CITEXT NOT NULL UNIQUE,
            name              TEXT,
            password_hash     TEXT NOT NULL,
            is_active         BOOLEAN NOT NULL DEFAULT TRUE,
            access_expires_at TIMESTAMPTZ,   -- NULL = acesso vitalício
            created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Migração idempotente para bancos criados antes da validade de acesso.
        ALTER TABLE users ADD COLUMN IF NOT EXISTS access_expires_at TIMESTAMPTZ;

        -- Redefinição de senha por código enviado por e-mail (um código ativo por vez).
        ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_code_hash TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_code_expires_at TIMESTAMPTZ;

        -- "devices" hoje é só o último aparelho usado por conta (exibido no
        -- painel/suporte) — NUNCA mais uma trava de acesso. UNIQUE em user_id
        -- continua (1 linha por conta, a mais recente sobrescreve via upsert);
        -- o que foi removido é a exclusividade de device_id entre CONTAS
        -- diferentes — era isso que impedia o mesmo aparelho de acessar mais
        -- de uma conta e travava o usuário nela para sempre.
        CREATE TABLE IF NOT EXISTS devices (
            id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id       UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
            device_id     TEXT NOT NULL,
            fingerprint   JSONB NOT NULL DEFAULT '{}'::jsonb,
            user_agent    TEXT,
            platform      TEXT,
            bound_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Migração idempotente: bancos criados antes desta mudança tinham um índice
        -- único em device_id, que impedia o mesmo aparelho de logar em outra conta.
        DROP INDEX IF EXISTS devices_device_id_key;

        CREATE TABLE IF NOT EXISTS sessions (
            id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash  TEXT NOT NULL UNIQUE,
            device_id   TEXT NOT NULL,
            created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
            expires_at  TIMESTAMPTZ NOT NULL,
            revoked_at  TIMESTAMPTZ
        );

        CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);

        CREATE TABLE IF NOT EXISTS login_attempts (
            id         BIGSERIAL PRIMARY KEY,
            email      CITEXT,
            device_id  TEXT,
            ip         TEXT,
            success    BOOLEAN NOT NULL,
            reason     TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts(email, created_at DESC);
    `;
    await pool.query(sql);
    schemaReady = true;
}

// ---------------------------------------------------------------------------
// Senha: scrypt (nativo, sem dependência binária)
// ---------------------------------------------------------------------------

async function hashPassword(password) {
    const salt = randomBytes(16);
    const derived = await scrypt(password, salt, 64);
    return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`;
}

async function verifyPassword(password, stored) {
    try {
        const [scheme, saltB64, hashB64] = stored.split('$');
        if (scheme !== 'scrypt') return false;
        const salt = Buffer.from(saltB64, 'base64');
        const expected = Buffer.from(hashB64, 'base64');
        const derived = await scrypt(password, salt, expected.length);
        return timingSafeEqual(derived, expected);
    } catch {
        return false;
    }
}

// ---------------------------------------------------------------------------
// Token de sessão: valor aleatório assinado, guardado no banco só como hash
// ---------------------------------------------------------------------------

function issueToken(sessionId) {
    const secret = process.env.TOKEN_SECRET;
    const raw = randomBytes(32).toString('base64url');
    const sig = createHmac('sha256', secret).update(`${sessionId}.${raw}`).digest('base64url');
    return `${sessionId}.${raw}.${sig}`;
}

function verifyTokenSignature(token) {
    const secret = process.env.TOKEN_SECRET;
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [sessionId, raw, sig] = parts;
    const expected = createHmac('sha256', secret).update(`${sessionId}.${raw}`).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return sessionId;
}

function tokenHash(token) {
    return createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Secret',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400'
};

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
        body: JSON.stringify(body)
    };
}

function parseBody(event) {
    if (!event.body) return {};
    const raw = event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body;
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

function clientIp(event) {
    return event.requestContext?.http?.sourceIp || null;
}

async function logAttempt(email, deviceId, ip, success, reason) {
    try {
        await pool.query(
            'INSERT INTO login_attempts (email, device_id, ip, success, reason) VALUES ($1,$2,$3,$4,$5)',
            [email || null, deviceId || null, ip, success, reason]
        );
    } catch (e) {
        console.error('logAttempt falhou:', e.message);
    }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Guard das rotas administrativas.
// Comparação em tempo constante sobre o SHA-256 dos dois valores: iguala o
// tamanho dos buffers (timingSafeEqual exige) sem vazar o comprimento do segredo.
// Sem ADMIN_SECRET no ambiente as rotas respondem 503 — nunca "aberto por omissão".
// ---------------------------------------------------------------------------

function requireAdmin(event) {
    const secret = process.env.ADMIN_SECRET;
    if (!secret) return json(503, { error: 'Rotas administrativas indisponíveis.' });
    const headers = event.headers || {};
    const sent = headers['x-admin-secret'] || headers['X-Admin-Secret'] || '';
    const a = createHash('sha256').update(String(sent)).digest();
    const b = createHash('sha256').update(secret).digest();
    if (!timingSafeEqual(a, b)) return json(401, { error: 'Não autorizado.' });
    return null; // null = autorizado
}

/** Normaliza uma linha de users (+ device opcional) para o formato de resposta. */
function adminUserPayload(row) {
    return {
        id: row.id,
        email: row.email,
        name: row.name,
        is_active: row.is_active,
        access_expires_at: row.access_expires_at,
        device_id: row.device_id ?? null,
        bound_at: row.bound_at ?? null,
        last_seen_at: row.last_seen_at ?? null
    };
}

const ADMIN_USER_SELECT = `
    SELECT u.id, u.email, u.name, u.is_active, u.access_expires_at,
           d.device_id, d.bound_at, d.last_seen_at
      FROM users u
      LEFT JOIN devices d ON d.user_id = u.id
`;

/** Traduz access_days do corpo em intervalo SQL. Devolve {ok, days} — days null = vitalício. */
function parseAccessDays(value) {
    if (value === undefined || value === null || value === 0 || value === 'lifetime') {
        return { ok: true, days: null };
    }
    const n = Number(value);
    const d = Math.floor(n);
    if (!Number.isFinite(n) || d < 1 || d > 36500) return { ok: false, days: null };
    return { ok: true, days: d };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

async function handleRegister(event) {
    const { email, password, name, device_id, fingerprint, access_days } = parseBody(event);
    const ip = clientIp(event);

    if (!EMAIL_RE.test(String(email || ''))) {
        return json(400, { error: 'E-mail inválido.' });
    }
    if (!password || String(password).length < 8) {
        return json(400, { error: 'A senha precisa ter no mínimo 8 caracteres.' });
    }
    if (!device_id) {
        return json(400, { error: 'device_id é obrigatório.' });
    }

    // Validade de acesso. Aceita:
    //   - number > 0  → conta expira daqui a N dias
    //   - null / undefined / 0 / "lifetime" → acesso vitalício (sem expiração)
    let accessDays = null; // null = vitalício
    if (access_days !== undefined && access_days !== null
        && access_days !== 0 && access_days !== 'lifetime') {
        accessDays = Number(access_days);
        if (!Number.isFinite(accessDays) || accessDays <= 0 || accessDays > 36500) {
            return json(400, { error: 'access_days inválido: use um número de dias entre 1 e 36500, ou omita para acesso vitalício.' });
        }
        accessDays = Math.floor(accessDays);
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const exists = await client.query('SELECT 1 FROM users WHERE email = $1', [email]);
        if (exists.rowCount) {
            await client.query('ROLLBACK');
            return json(409, { error: 'Este e-mail já está cadastrado.' });
        }

        const passwordHash = await hashPassword(password);
        // access_expires_at = now() + accessDays, ou NULL (vitalício).
        const userRes = await client.query(
            `INSERT INTO users (email, name, password_hash, access_expires_at)
             VALUES ($1, $2, $3,
                     CASE WHEN $4::int IS NULL THEN NULL
                          ELSE now() + ($4 || ' days')::interval END)
             RETURNING id, email, name, access_expires_at, created_at`,
            [email, name || null, passwordHash, accessDays]
        );
        const user = userRes.rows[0];

        // Upsert: 1 linha por usuário, só como "último aparelho usado" — nunca trava
        // login de outro dispositivo, nem impede este dispositivo de logar em outra conta.
        await client.query(
            `INSERT INTO devices (user_id, device_id, fingerprint, user_agent, platform)
             VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (user_id) DO UPDATE SET
                device_id = EXCLUDED.device_id, fingerprint = EXCLUDED.fingerprint,
                user_agent = EXCLUDED.user_agent, platform = EXCLUDED.platform,
                last_seen_at = now()`,
            [
                user.id,
                device_id,
                JSON.stringify(fingerprint || {}),
                event.headers?.['user-agent'] || null,
                fingerprint?.platform || null
            ]
        );

        const sessionId = randomUUID();
        const token = issueToken(sessionId);
        // A sessão expira no menor entre o TTL padrão e a validade da conta.
        // LEAST ignora NULL, então conta vitalícia usa só o TTL padrão.
        await client.query(
            `INSERT INTO sessions (id, user_id, token_hash, device_id, expires_at)
             VALUES ($1,$2,$3,$4,
                     LEAST(now() + ($5 || ' days')::interval, $6::timestamptz))`,
            [sessionId, user.id, tokenHash(token), device_id, String(SESSION_TTL_DAYS), user.access_expires_at]
        );

        await client.query('COMMIT');
        await logAttempt(email, device_id, ip, true, 'register');

        // Best-effort: falha de e-mail nunca derruba o cadastro (a conta já existe e o
        // token já foi emitido — o front loga o usuário mesmo se o e-mail não sair).
        sendWelcomeEmail(email, { name, password }).catch((e) => {
            console.error('sendWelcomeEmail falhou:', e.message);
        });

        return json(201, {
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                access_expires_at: user.access_expires_at,   // null = vitalício
                created_at: user.created_at
            },
            device: { device_id, bound: true }
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('register:', error);
        return json(500, { error: 'Falha ao cadastrar.', detail: error.message });
    } finally {
        client.release();
    }
}

async function handleLogin(event) {
    const { email, password, device_id, fingerprint } = parseBody(event);
    const ip = clientIp(event);

    if (!email || !password || !device_id) {
        return json(400, { error: 'email, password e device_id são obrigatórios.' });
    }

    try {
        const userRes = await pool.query(
            'SELECT id, email, name, password_hash, is_active, access_expires_at FROM users WHERE email = $1',
            [email]
        );

        if (!userRes.rowCount) {
            await logAttempt(email, device_id, ip, false, 'user_not_found');
            return json(401, { error: 'E-mail ou senha inválidos.' });
        }

        const user = userRes.rows[0];

        if (!(await verifyPassword(password, user.password_hash))) {
            await logAttempt(email, device_id, ip, false, 'bad_password');
            return json(401, { error: 'E-mail ou senha inválidos.' });
        }

        if (!user.is_active) {
            await logAttempt(email, device_id, ip, false, 'inactive');
            return json(403, { error: 'Conta desativada.' });
        }

        // ---- Validade de acesso ----
        if (user.access_expires_at && new Date(user.access_expires_at) <= new Date()) {
            // Acesso expirou: derruba qualquer sessão remanescente e barra o login.
            await pool.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
            await logAttempt(email, device_id, ip, false, 'access_expired');
            return json(403, {
                error: 'O acesso desta conta expirou.',
                code: 'ACCESS_EXPIRED',
                access_expires_at: user.access_expires_at
            });
        }

        // Registra o dispositivo como o último usado nesta conta — só auditoria/
        // suporte, NUNCA trava login. Qualquer dispositivo entra em qualquer conta.
        await pool.query(
            `INSERT INTO devices (user_id, device_id, fingerprint, user_agent, platform)
             VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (user_id) DO UPDATE SET
                device_id = EXCLUDED.device_id, fingerprint = EXCLUDED.fingerprint,
                user_agent = EXCLUDED.user_agent, platform = EXCLUDED.platform,
                last_seen_at = now()`,
            [
                user.id,
                device_id,
                JSON.stringify(fingerprint || {}),
                event.headers?.['user-agent'] || null,
                fingerprint?.platform || null
            ]
        );

        const sessionId = randomUUID();
        const token = issueToken(sessionId);
        // Sessão nunca ultrapassa a validade da conta (LEAST ignora NULL).
        await pool.query(
            `INSERT INTO sessions (id, user_id, token_hash, device_id, expires_at)
             VALUES ($1,$2,$3,$4,
                     LEAST(now() + ($5 || ' days')::interval, $6::timestamptz))`,
            [sessionId, user.id, tokenHash(token), device_id, String(SESSION_TTL_DAYS), user.access_expires_at]
        );

        await logAttempt(email, device_id, ip, true, 'login');

        return json(200, {
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                access_expires_at: user.access_expires_at   // null = vitalício
            },
            device: { device_id, bound: true }
        });
    } catch (error) {
        console.error('login:', error);
        return json(500, { error: 'Falha ao autenticar.', detail: error.message });
    }
}

async function authenticate(event) {
    const header = event.headers?.authorization || event.headers?.Authorization || '';
    const token = header.replace(/^Bearer\s+/i, '').trim();
    if (!token) return { error: json(401, { error: 'Token ausente.' }) };

    const sessionId = verifyTokenSignature(token);
    if (!sessionId) return { error: json(401, { error: 'Token inválido.' }) };

    const res = await pool.query(
        `SELECT s.id, s.user_id, s.device_id, s.expires_at, s.revoked_at,
                u.email, u.name, u.is_active, u.access_expires_at
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = $1 AND s.token_hash = $2`,
        [sessionId, tokenHash(token)]
    );

    if (!res.rowCount) return { error: json(401, { error: 'Sessão não encontrada.' }) };

    const session = res.rows[0];
    if (session.revoked_at) return { error: json(401, { error: 'Sessão revogada.' }) };
    if (new Date(session.expires_at) < new Date()) return { error: json(401, { error: 'Sessão expirada.' }) };
    if (!session.is_active) return { error: json(403, { error: 'Conta desativada.' }) };

    // Validade de acesso: ao expirar, a sessão é revogada e o usuário deslogado.
    // Isso vale para toda rota que passa por authenticate(), inclusive /api/me.
    if (session.access_expires_at && new Date(session.access_expires_at) <= new Date()) {
        await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [session.id]);
        return {
            error: json(403, {
                error: 'O acesso desta conta expirou.',
                code: 'ACCESS_EXPIRED',
                access_expires_at: session.access_expires_at
            })
        };
    }

    return { session };
}

async function handleMe(event) {
    const { error, session } = await authenticate(event);
    if (error) return error;

    // Só informativo agora — nunca bloqueia. device_id do corpo não é mais comparado.
    const devRes = await pool.query('SELECT device_id, bound_at, last_seen_at FROM devices WHERE user_id = $1', [session.user_id]);
    const bound = devRes.rows[0] || null;

    return json(200, {
        user: {
            id: session.user_id,
            email: session.email,
            name: session.name,
            access_expires_at: session.access_expires_at   // null = vitalício
        },
        device: bound
    });
}

async function handleLogout(event) {
    const { error, session } = await authenticate(event);
    if (error) return error;
    await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [session.id]);
    return json(200, { ok: true });
}

// ---------------------------------------------------------------------------
// Redefinição de senha por código enviado por e-mail.
// Nunca revela se o e-mail existe: /forgot-password sempre responde 200,
// e só manda o e-mail de fato quando a conta existe — quem tenta enumerar
// e-mails cadastrados não aprende nada pela resposta.
// ---------------------------------------------------------------------------

function generateResetCode() {
    // 6 dígitos, 000000–999999, sempre com zero à esquerda preservado.
    return String(randomInt(0, 1000000)).padStart(6, '0');
}

async function handleForgotPassword(event) {
    const { email } = parseBody(event);
    const ip = clientIp(event);

    if (!EMAIL_RE.test(String(email || ''))) {
        return json(400, { error: 'E-mail inválido.' });
    }

    const userRes = await pool.query('SELECT id, name FROM users WHERE email = $1', [email]);
    if (userRes.rowCount) {
        const user = userRes.rows[0];
        const code = generateResetCode();
        const codeHash = createHash('sha256').update(code).digest('hex');
        await pool.query(
            `UPDATE users SET reset_code_hash = $2, reset_code_expires_at = now() + ($3 || ' minutes')::interval
             WHERE id = $1`,
            [user.id, codeHash, String(RESET_CODE_TTL_MINUTES)]
        );
        await logAttempt(email, null, ip, true, 'forgot_password_requested');
        // Best-effort: se o SMTP cair, a conta não fica presa — a pessoa tenta de novo.
        sendResetCodeEmail(email, code).catch((e) => {
            console.error('sendResetCodeEmail falhou:', e.message);
        });
    }

    return json(200, { ok: true, message: 'Se este e-mail estiver cadastrado, um código foi enviado.' });
}

async function handleResetPassword(event) {
    const { email, code, new_password } = parseBody(event);
    const ip = clientIp(event);

    if (!EMAIL_RE.test(String(email || '')) || !code || !new_password) {
        return json(400, { error: 'email, code e new_password são obrigatórios.' });
    }
    if (String(new_password).length < 8) {
        return json(400, { error: 'A senha precisa ter no mínimo 8 caracteres.' });
    }

    const userRes = await pool.query(
        'SELECT id, reset_code_hash, reset_code_expires_at FROM users WHERE email = $1',
        [email]
    );
    if (!userRes.rowCount) {
        await logAttempt(email, null, ip, false, 'reset_password_user_not_found');
        return json(400, { error: 'Código inválido ou expirado.' });
    }

    const user = userRes.rows[0];
    if (!user.reset_code_hash || !user.reset_code_expires_at || new Date(user.reset_code_expires_at) <= new Date()) {
        await logAttempt(email, null, ip, false, 'reset_password_expired');
        return json(400, { error: 'Código inválido ou expirado.' });
    }

    const sentHash = createHash('sha256').update(String(code)).digest('hex');
    const a = Buffer.from(sentHash);
    const b = Buffer.from(user.reset_code_hash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
        await logAttempt(email, null, ip, false, 'reset_password_bad_code');
        return json(400, { error: 'Código inválido ou expirado.' });
    }

    const passwordHash = await hashPassword(String(new_password));
    await pool.query(
        `UPDATE users SET password_hash = $2, reset_code_hash = NULL, reset_code_expires_at = NULL, updated_at = now()
         WHERE id = $1`,
        [user.id, passwordHash]
    );
    // Senha trocada: revoga toda sessão existente — um token antigo (ou vazado)
    // não pode continuar valendo depois da troca.
    await pool.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
    await logAttempt(email, null, ip, true, 'reset_password_success');

    return json(200, { ok: true });
}

// ---------------------------------------------------------------------------
// Rotas administrativas (consumidas só pelo servidor do LaranjaPay).
// A conta criada aqui NASCE ÓRFÃ: sem linha em `devices`. Diferente de antes,
// isso não é mais estritamente necessário (dispositivo não trava mais ninguém),
// mas continua sendo o comportamento natural — a conta só ganha um device
// registrado quando alguém de fato loga com ela.
// ---------------------------------------------------------------------------

async function handleAdminCreate(event) {
    const { email, password, name, access_days } = parseBody(event);

    if (!EMAIL_RE.test(String(email || ''))) return json(400, { error: 'E-mail inválido.' });
    if (!password || String(password).length < 8) {
        return json(400, { error: 'A senha precisa ter no mínimo 8 caracteres.' });
    }
    const parsed = parseAccessDays(access_days);
    if (!parsed.ok) {
        return json(400, { error: 'access_days inválido: use um número entre 1 e 36500, ou omita para vitalício.' });
    }

    const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (exists.rowCount > 0) return json(409, { error: 'E-mail já cadastrado.' });

    const hash = await hashPassword(String(password));
    const expiresSql = parsed.days === null ? null : `${parsed.days} days`;
    const inserted = await pool.query(
        `INSERT INTO users (email, name, password_hash, access_expires_at)
         VALUES ($1, $2, $3, CASE WHEN $4::text IS NULL THEN NULL ELSE now() + $4::interval END)
         RETURNING id, email, name, is_active, access_expires_at`,
        [email, name || null, hash, expiresSql]
    );

    await logAttempt(email, null, clientIp(event), true, 'admin_create');
    return json(201, { user: adminUserPayload(inserted.rows[0]) });
}

async function handleAdminList(event) {
    const raw = event.queryStringParameters?.ids || '';
    const ids = raw.split(',').map((s) => s.trim()).filter((s) => UUID_RE.test(s)).slice(0, 200);
    if (ids.length === 0) return json(200, { users: [] });

    const r = await pool.query(`${ADMIN_USER_SELECT} WHERE u.id = ANY($1::uuid[])`, [ids]);
    return json(200, { users: r.rows.map(adminUserPayload) });
}

async function handleAdminPatch(event, id) {
    if (!UUID_RE.test(id)) return json(400, { error: 'id inválido.' });
    const body = parseBody(event);

    const exists = await pool.query('SELECT 1 FROM users WHERE id = $1', [id]);
    if (exists.rowCount === 0) return json(404, { error: 'Conta não encontrada.' });

    if (body.unbind_device === true) {
        await pool.query('DELETE FROM devices WHERE user_id = $1', [id]);
        await logAttempt(null, null, clientIp(event), true, 'admin_unbind');
    } else if (body.lifetime === true) {
        await pool.query('UPDATE users SET access_expires_at = NULL, updated_at = now() WHERE id = $1', [id]);
    } else if (body.access_days !== undefined) {
        const parsed = parseAccessDays(body.access_days);
        if (!parsed.ok) return json(400, { error: 'access_days inválido: use um número entre 1 e 36500.' });
        if (parsed.days === null) {
            await pool.query('UPDATE users SET access_expires_at = NULL, updated_at = now() WHERE id = $1', [id]);
        } else {
            await pool.query(
                'UPDATE users SET access_expires_at = now() + $2::interval, updated_at = now() WHERE id = $1',
                [id, `${parsed.days} days`]
            );
        }
    } else if (typeof body.is_active === 'boolean') {
        await pool.query('UPDATE users SET is_active = $2, updated_at = now() WHERE id = $1', [id, body.is_active]);
    } else {
        return json(400, { error: 'Nada para atualizar: use access_days, lifetime, is_active ou unbind_device.' });
    }

    const r = await pool.query(`${ADMIN_USER_SELECT} WHERE u.id = $1`, [id]);
    return json(200, { user: adminUserPayload(r.rows[0]) });
}

async function handleAdminDelete(event, id) {
    if (!UUID_RE.test(id)) return json(400, { error: 'id inválido.' });
    // ON DELETE CASCADE limpa devices e sessions. Idempotente: apagar o que já
    // não existe também responde 200, para o retry do cliente não virar erro.
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    await logAttempt(null, null, clientIp(event), true, 'admin_delete');
    return json(200, { ok: true });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const handler = async (event) => {
    const method = event.requestContext?.http?.method || 'GET';
    const path = (event.rawPath || '/').replace(/\/+$/, '') || '/';

    if (method === 'OPTIONS') {
        return { statusCode: 204, headers: CORS, body: '' };
    }

    try {
        await ensureSchema();
    } catch (error) {
        console.error('ensureSchema:', error);
        return json(500, { error: 'Banco indisponível.' });
    }

    try {
        if (path === '/health') {
            const r = await pool.query('SELECT now() AS ts');
            return json(200, { ok: true, db_time: r.rows[0].ts });
        }
        if (path === '/api/register' && method === 'POST') return await handleRegister(event);
        if (path === '/api/login' && method === 'POST') return await handleLogin(event);
        if (path === '/api/me') return await handleMe(event);
        if (path === '/api/logout' && method === 'POST') return await handleLogout(event);
        if (path === '/api/forgot-password' && method === 'POST') return await handleForgotPassword(event);
        if (path === '/api/reset-password' && method === 'POST') return await handleResetPassword(event);

        // ----- rotas administrativas -----
        if (path === '/api/admin/users' || path.startsWith('/api/admin/users/')) {
            const denied = requireAdmin(event);
            if (denied) return denied;

            if (path === '/api/admin/users' && method === 'POST') return await handleAdminCreate(event);
            if (path === '/api/admin/users' && method === 'GET') return await handleAdminList(event);

            const id = path.slice('/api/admin/users/'.length);
            if (id && method === 'PATCH') return await handleAdminPatch(event, id);
            if (id && method === 'DELETE') return await handleAdminDelete(event, id);
        }

        return json(404, { error: 'Rota não encontrada.', path });
    } catch (error) {
        console.error('handler:', error);
        return json(500, { error: 'Erro interno.' });
    }
};
