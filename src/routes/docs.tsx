import { createFileRoute, Link } from '@tanstack/react-router';
import { useState, useEffect, useRef } from 'react';
import { Menu, X, ArrowRight, ChevronRight, BookOpen } from 'lucide-react';
import laranjaPayLogo from '@/assets/laranajapay-logo.png';

export const Route = createFileRoute('/docs')({
  head: () => ({
    meta: [
      { title: 'LaranjaPay — API Reference' },
      {
        name: 'description',
        content:
          'Complete API reference for LaranjaPay — authentication, PIX cashin/cashout, balance, profile, and transactions.',
      },
    ],
  }),
  component: DocsPage,
});

/* ─── Types ─────────────────────────────────────────────────────────── */
type Lang = 'pt' | 'en';

/* ─── Sidebar sections ──────────────────────────────────────────────── */
const SECTIONS = [
  { id: 'intro', pt: 'Introdução', en: 'Introduction' },
  { id: 'auth', pt: 'Autenticação', en: 'Authentication' },
  { id: 'mobile-auth', pt: 'Login Mobile', en: 'Mobile Login' },
  { id: 'balance', pt: 'Saldo', en: 'Balance' },
  { id: 'profile', pt: 'Perfil', en: 'Profile' },
  { id: 'cashin', pt: 'Cobrar PIX', en: 'Receive PIX' },
  { id: 'cashout', pt: 'Enviar PIX', en: 'Send PIX' },
  { id: 'transactions', pt: 'Transações', en: 'Transactions' },
  { id: 'webhooks', pt: 'Webhooks', en: 'Webhooks' },
  { id: 'errors', pt: 'Erros', en: 'Errors' },
  { id: 'scopes', pt: 'Escopos', en: 'Scopes' },
] as const;

/* ─── TerminalBlock ──────────────────────────────────────────────────── */
interface TerminalBlockProps {
  filename: string;
  children: React.ReactNode;
}

function TerminalBlock({ filename, children }: TerminalBlockProps) {
  return (
    <div className="rounded-xl overflow-hidden shadow-2xl border border-white/5 font-mono text-sm">
      {/* Window chrome */}
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#1e1e1e] border-b border-white/8">
        <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
        <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
        <span className="h-3 w-3 rounded-full bg-[#28C840]" />
        <span className="mx-auto text-xs text-white/30 tracking-wide">{filename}</span>
      </div>
      {/* Code body */}
      <pre className="bg-[#0d0d0d] text-[#e5e7eb] p-5 overflow-x-auto leading-relaxed whitespace-pre">
        {children}
      </pre>
    </div>
  );
}

/* ─── Syntax helpers ─────────────────────────────────────────────────── */
const O = ({ c }: { c: string }) => (
  <span style={{ color: '#E25A12' }}>{c}</span>
);
const G = ({ c }: { c: string }) => (
  <span style={{ color: '#6b7280' }}>{c}</span>
);
const W = ({ c }: { c: string }) => (
  <span style={{ color: '#e5e7eb' }}>{c}</span>
);
const B = ({ c }: { c: string }) => (
  <span style={{ color: '#60a5fa' }}>{c}</span>
);

/* ─── Badge ──────────────────────────────────────────────────────────── */
function MethodBadge({ method }: { method: 'GET' | 'POST' | 'DELETE' }) {
  const colors = {
    GET: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
    POST: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    DELETE: 'bg-red-500/15 text-red-400 border-red-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold font-mono ${colors[method]}`}
    >
      {method}
    </span>
  );
}

/* ─── ParamRow ───────────────────────────────────────────────────────── */
function ParamRow({
  name,
  type,
  required,
  desc,
}: {
  name: string;
  type: string;
  required: boolean;
  desc: string;
}) {
  return (
    <tr className="border-b border-border/40 last:border-0">
      <td className="py-3 pr-4 align-top">
        <code className="text-xs text-[#E25A12] font-mono">{name}</code>
      </td>
      <td className="py-3 pr-4 align-top">
        <code className="text-xs text-foreground/50">{type}</code>
      </td>
      <td className="py-3 pr-4 align-top">
        {required ? (
          <span className="text-xs text-destructive font-medium">required</span>
        ) : (
          <span className="text-xs text-foreground/40">optional</span>
        )}
      </td>
      <td className="py-3 align-top text-sm text-foreground/70">{desc}</td>
    </tr>
  );
}

/* ─── SectionTitle ───────────────────────────────────────────────────── */
function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="scroll-mt-24 text-2xl font-bold text-foreground mb-2 pt-8 first:pt-0"
    >
      {children}
    </h2>
  );
}

function EndpointTitle({
  method,
  path,
  title,
}: {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  title: string;
}) {
  return (
    <div className="mt-8 mb-4">
      <p className="text-base font-semibold text-foreground mb-2">{title}</p>
      <div className="flex items-center gap-2">
        <MethodBadge method={method} />
        <code className="text-sm font-mono text-foreground/70">{path}</code>
      </div>
    </div>
  );
}

/* ─── Divider ────────────────────────────────────────────────────────── */
function Divider() {
  return <div className="my-10 border-t border-border/50" />;
}

/* ─── Navbar ─────────────────────────────────────────────────────────── */
function Navbar({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled ? 'border-b border-white/[0.08] bg-black/60 backdrop-blur-xl' : 'bg-transparent'
      }`}
    >
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={laranjaPayLogo} alt="LaranjaPay" className="h-10 w-auto" />
          </Link>
          <span className="hidden text-xs font-semibold uppercase tracking-widest text-foreground/30 md:block">
            API Reference
          </span>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {/* PT/EN toggle */}
          <button
            onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')}
            className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground/70 transition-colors hover:bg-muted"
          >
            {lang === 'pt' ? 'EN' : 'PT'}
          </button>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.03]"
          >
            {lang === 'pt' ? 'Criar conta' : 'Get started'} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')}
            className="rounded border border-border px-2 py-1 text-xs font-bold text-foreground/60"
          >
            {lang === 'pt' ? 'EN' : 'PT'}
          </button>
          <button
            className="grid h-9 w-9 place-items-center rounded-lg border border-border"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="border-t border-border bg-background/95 px-5 py-4 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-1">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                {s[lang]}
              </a>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

/* ─── Sidebar ────────────────────────────────────────────────────────── */
function Sidebar({ lang, active }: { lang: Lang; active: string }) {
  return (
    <aside className="hidden lg:block w-56 shrink-0">
      <div className="sticky top-24 space-y-0.5">
        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-widest text-foreground/30">
          {lang === 'pt' ? 'Referência' : 'Reference'}
        </p>
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors ${
              active === s.id
                ? 'bg-primary/10 text-primary font-medium'
                : 'text-foreground/60 hover:text-foreground hover:bg-muted'
            }`}
          >
            {active === s.id && <ChevronRight className="h-3 w-3 shrink-0" />}
            {active !== s.id && <span className="w-3" />}
            {s[lang]}
          </a>
        ))}
      </div>
    </aside>
  );
}

/* ─── Footer ─────────────────────────────────────────────────────────── */
function Footer({ lang }: { lang: Lang }) {
  return (
    <footer className="border-t border-border bg-card mt-24">
      <div className="mx-auto max-w-7xl px-5 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
        <p>© {new Date().getFullYear()} LaranjaPay. {lang === 'pt' ? 'Todos os direitos reservados.' : 'All rights reserved.'}</p>
        <div className="flex gap-5">
          <Link to="/termos" className="hover:text-foreground transition-colors">{lang === 'pt' ? 'Termos' : 'Terms'}</Link>
          <Link to="/privacidade" className="hover:text-foreground transition-colors">{lang === 'pt' ? 'Privacidade' : 'Privacy'}</Link>
          <Link to="/" className="hover:text-foreground transition-colors">{lang === 'pt' ? 'Início' : 'Home'}</Link>
        </div>
      </div>
    </footer>
  );
}

/* ─── Content ────────────────────────────────────────────────────────── */
function Content({ lang }: { lang: Lang }) {
  const pt = lang === 'pt';
  const BASE = 'https://api.laranja.site/api/v2';

  return (
    <div className="min-w-0 flex-1 space-y-0">

      {/* ── Introdução ──────────────────────────────────────────── */}
      <SectionTitle id="intro">
        {pt ? 'Introdução' : 'Introduction'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed">
        {pt
          ? 'A API LaranjaPay permite que você integre pagamentos PIX à sua plataforma de forma programática. Todas as requisições são feitas via HTTPS e retornam JSON.'
          : 'The LaranjaPay API lets you integrate PIX payments into your platform programmatically. All requests are made over HTTPS and return JSON.'}
      </p>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Base URL', value: BASE },
          { label: 'Version', value: 'v2' },
          { label: pt ? 'Autenticação' : 'Auth', value: 'OAuth2 Bearer' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-foreground/40 font-medium uppercase tracking-wide mb-1">{item.label}</p>
            <code className="text-sm text-foreground font-mono">{item.value}</code>
          </div>
        ))}
      </div>

      <Divider />

      {/* ── Autenticação ────────────────────────────────────────── */}
      <SectionTitle id="auth">
        {pt ? 'Autenticação' : 'Authentication'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'A API usa OAuth2 com o fluxo client_credentials. Use seu Client ID e Client Secret para obter um access token. O token expira em 1 hora.'
          : 'The API uses OAuth2 with the client_credentials flow. Use your Client ID and Client Secret to obtain an access token. Tokens expire after 1 hour.'}
      </p>

      <EndpointTitle
        method="POST"
        path={`${BASE.replace('https://api.laranja.site', '')}/oauth/token`}
        title={pt ? 'Obter token de acesso' : 'Get access token'}
      />

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Header</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Valor' : 'Value'}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border/40">
              <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">Authorization</code></td>
              <td className="px-4 py-3 text-sm text-foreground/70">Basic {'{base64(client_id:client_secret)}'}</td>
            </tr>
            <tr>
              <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">Content-Type</code></td>
              <td className="px-4 py-3 text-sm text-foreground/70">application/x-www-form-urlencoded</td>
            </tr>
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="auth.sh">
        {`curl -X POST ${BASE}/oauth/token \\
  -H `}<O c={'"Authorization: Basic '} /><O c={'czBtZUNsaWVudElk...'} /><O c={'"'} />{` \\
  -H `}<O c={'"Content-Type: application/x-www-form-urlencoded"'} />{` \\
  -d `}<O c={"'grant_type=client_credentials'"} />{`

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"access_token"'} />{`: `}<O c={'"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."'} />{`,
  `}<O c={'"expires_in"'} />{`: `}<B c={'3600'} />{`
}`}
      </TerminalBlock>

      <p className="mt-4 text-sm text-foreground/60">
        {pt
          ? 'Use o token retornado no header Authorization: Bearer {token} em todas as requisições subsequentes.'
          : 'Use the returned token in the Authorization: Bearer {token} header for all subsequent requests.'}
      </p>

      <Divider />

      {/* ── Login Mobile ────────────────────────────────────────── */}
      <SectionTitle id="mobile-auth">
        {pt ? 'Login Mobile' : 'Mobile Login'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Fluxo de autenticação separado, pensado para apps mobile: em vez de client_id/client_secret, o próprio USUÁRIO autentica com email e senha (mais um código 2FA, se ativado). O resultado é um par de tokens de sessão — access_token (JWT de curta duração) e refresh_token (opaco, de longa duração) — bem diferente do access_token de aplicativo obtido via oauth_token.'
          : "A separate authentication flow built for mobile apps: instead of client_id/client_secret, the end USER authenticates directly with email and password (plus a 2FA code, if enabled). The result is a session token pair — a short-lived JWT access_token and an opaque, long-lived refresh_token — quite different from the app's access_token obtained via oauth_token."}
      </p>

      <div className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
        <p className="text-sm font-semibold text-amber-400 mb-1">
          {pt ? 'Limitação atual' : 'Current limitation'}
        </p>
        <p className="text-sm text-foreground/70">
          {pt
            ? 'O access_token mobile É um Bearer token válido — mesmo header Authorization: Bearer {token} usado pelos apps servidor-a-servidor. Mas hoje os endpoints v2 pré-existentes (balance, profile, cashin, cashout, account/transactions/list) ainda o REJEITAM com 403 FORBIDDEN, mesmo com o token válido e não expirado: cada um deles só aceita o token opaco de aplicativo obtido via oauth_token. Na prática, hoje o access_token mobile só serve para chamar os próprios endpoints de auth abaixo (login/refresh/logout). Habilitar os demais endpoints para aceitar o token mobile é trabalho já mapeado, mas ainda não implementado.'
            : 'The mobile access_token IS a valid Bearer token — the same Authorization: Bearer {token} header used by server-to-server apps. But today the pre-existing v2 endpoints (balance, profile, cashin, cashout, account/transactions/list) still REJECT it with 403 FORBIDDEN, even when the token is valid and unexpired: each one only accepts the opaque app token obtained via oauth_token. In practice, today the mobile access_token can only be used to call the auth endpoints below (login/refresh/logout). Enabling the other endpoints to accept the mobile token is planned work, not yet implemented.'}
        </p>
      </div>

      <EndpointTitle
        method="POST"
        path="/api/v2/auth/login"
        title={pt ? 'Login do usuário (mobile)' : 'User login (mobile)'}
      />
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Autentica o usuário com email e senha. Se a conta tiver 2FA ativado, twoFactorCode é obrigatório (senão a resposta é TWO_FACTOR_REQUIRED).'
          : 'Authenticates the user with email and password. If the account has 2FA enabled, twoFactorCode is required (otherwise the response is TWO_FACTOR_REQUIRED).'}
      </p>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="email" type="string" required desc={pt ? 'E-mail cadastrado do usuário' : "User's registered email"} />
            <ParamRow name="password" type="string" required desc={pt ? 'Senha do usuário' : 'User password'} />
            <ParamRow name="twoFactorCode" type="string" required={false} desc={pt ? 'Código 2FA — obrigatório somente se a conta tiver 2FA ativado' : '2FA code — required only if the account has 2FA enabled'} />
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="login.sh">
        {`curl -X POST ${BASE}/auth/login \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<O c={'"email"'} />{`: `}<O c={'"fulano@example.com"'} />{`,
    `}<O c={'"password"'} />{`: `}<O c={'"Senha-Forte!123"'} />{`
  }'

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"access_token"'} />{`: `}<O c={'"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLXV1aWQi...(15min)"'} />{`,
  `}<O c={'"refresh_token"'} />{`: `}<O c={'"9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b...(30d)"'} />{`,
  `}<O c={'"user"'} />{`: {
    `}<O c={'"id"'} />{`: `}<O c={'"usr_7NpXqRmL"'} />{`,
    `}<O c={'"email"'} />{`: `}<O c={'"fulano@example.com"'} />{`,
    `}<O c={'"fullName"'} />{`: `}<O c={'"Fulano da Silva"'} />{`,
    `}<O c={'"username"'} />{`: `}<O c={'"fulaninho"'} />{`
  },
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_2mKpXvRq"'} />{`,
  `}<O c={'"timestamp"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <div className="mt-4 mb-8 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">HTTP</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Code</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['401', 'INVALID_CREDENTIALS', pt ? 'E-mail ou senha incorretos' : 'Incorrect email or password'],
              ['401', 'TWO_FACTOR_REQUIRED', pt ? 'Código 2FA ausente ou inválido' : '2FA code missing or invalid'],
              ['423', 'ACCOUNT_SUSPENDED', pt ? 'Conta suspensa' : 'Account suspended'],
              ['429', 'RATE_LIMITED', pt ? 'Muitas tentativas — 5 tentativas falhas em 15 min' : 'Too many attempts — 5 failed attempts per 15 min'],
            ].map(([status, code, desc]) => (
              <tr key={code} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3"><span className="text-xs font-mono font-bold text-amber-400">{status}</span></td>
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">{code}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <EndpointTitle
        method="POST"
        path="/api/v2/auth/refresh"
        title={pt ? 'Renovar tokens' : 'Refresh tokens'}
      />
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Troca um refresh_token válido por um novo par access_token + refresh_token. O refresh_token usado é revogado atomicamente antes do novo par ser emitido (rotação de token) — reutilizá-lo depois (ex: duas chamadas concorrentes, ou um replay) falha com REFRESH_INVALID. Chame este endpoint proativamente pouco antes dos 15 minutos do access_token expirarem.'
          : 'Exchanges a valid refresh_token for a new access_token + refresh_token pair. The refresh_token used is atomically revoked before the new pair is issued (token rotation) — reusing it afterwards (e.g. two concurrent calls, or a replay) fails with REFRESH_INVALID. Call this endpoint proactively shortly before the access_token 15-minute TTL expires.'}
      </p>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="refresh_token" type="string" required desc={pt ? 'O refresh_token retornado por auth_login ou por uma chamada anterior a este endpoint' : 'The refresh_token returned by auth_login or by a previous call to this endpoint'} />
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="refresh.sh">
        {`curl -X POST ${BASE}/auth/refresh \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<O c={'"refresh_token"'} />{`: `}<O c={'"9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b..."'} />{`
  }'

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"access_token"'} />{`: `}<O c={'"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLXV1aWQi...(new, 15min)"'} />{`,
  `}<O c={'"refresh_token"'} />{`: `}<O c={'"a1c3e5f7b9d1c3e5f7b9d1c3e5f7b9d1...(new, 30d)"'} />{`,
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_5qLmXpVr"'} />{`,
  `}<O c={'"timestamp"'} />{`: `}<O c={'"2026-06-17T14:45:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <div className="mt-4 mb-8 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">HTTP</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Code</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['400', 'MISSING_REQUIRED_FIELD', pt ? 'refresh_token ausente' : 'refresh_token missing'],
              ['401', 'REFRESH_INVALID', pt ? 'Token já revogado, expirado ou inválido — trate como sessão encerrada e refaça o login' : 'Token already revoked, expired or invalid — treat as session ended and log in again'],
            ].map(([status, code, desc]) => (
              <tr key={code} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3">
                  <span className={`text-xs font-mono font-bold ${status?.startsWith('4') ? 'text-amber-400' : 'text-red-400'}`}>{status}</span>
                </td>
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">{code}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <EndpointTitle
        method="POST"
        path="/api/v2/auth/logout"
        title={pt ? 'Encerrar sessão' : 'Logout'}
      />
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Revoga o refresh_token do dispositivo atual, sem afetar outros dispositivos logados. É idempotente: chamar de novo com o mesmo token (ou um token já revogado/inexistente) ainda retorna 200, sem vazar se o token era válido.'
          : "Revokes the current device's refresh_token, without affecting other logged-in devices. It's idempotent: calling again with the same token (or an already-revoked/nonexistent token) still returns 200, without leaking whether the token was valid."}
      </p>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="refresh_token" type="string" required desc={pt ? 'O refresh_token do dispositivo a ser encerrado' : "The device's refresh_token to revoke"} />
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="logout.sh">
        {`curl -X POST ${BASE}/auth/logout \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<O c={'"refresh_token"'} />{`: `}<O c={'"9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b..."'} />{`
  }'

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"message"'} />{`: `}<O c={'"logout realizado"'} />{`,
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_9vNpKqXm"'} />{`,
  `}<O c={'"timestamp"'} />{`: `}<O c={'"2026-06-17T15:00:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <p className="mt-4 text-sm text-foreground/60">
        {pt
          ? 'Erro possível: 400 MISSING_REQUIRED_FIELD (refresh_token ausente).'
          : 'Possible error: 400 MISSING_REQUIRED_FIELD (refresh_token missing).'}
      </p>

      <Divider />

      {/* ── Saldo ───────────────────────────────────────────────── */}
      <SectionTitle id="balance">
        {pt ? 'Saldo' : 'Balance'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Consulte o saldo disponível e o saldo a liberar da sua conta.'
          : 'Query the available balance and the pending release balance of your account.'}
      </p>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'A conta tem duas carteiras PIX independentes — principal ("PIX Principal") e secundaria ("PIX Plus") — cada uma com saldo próprio. O campo data.available é a soma das duas; o detalhamento por carteira vem em data.wallets.'
          : 'The account has two independent PIX wallets — principal ("PIX Principal") and secundaria ("PIX Plus") — each with its own balance. The data.available field is the sum of both; the per-wallet breakdown comes in data.wallets.'}
      </p>

      <EndpointTitle
        method="GET"
        path="/api/v2/balance"
        title={pt ? 'Consultar saldo' : 'Get balance'}
      />

      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-foreground/50">{pt ? 'Escopo necessário:' : 'Required scope:'}</span>
        <code className="rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]">balance.read</code>
      </div>

      <TerminalBlock filename="balance.sh">
        {`curl -X GET ${BASE}/balance \\
  -H `}<O c={'"Authorization: Bearer sk_live_•••"'} />{`

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"data"'} />{`: {
    `}<O c={'"available"'} />{`: `}<B c={'1250.00'} />{`,
    `}<O c={'"pending"'} />{`: `}<B c={'320.00'} />{`,
    `}<O c={'"currency"'} />{`: `}<O c={'"BRL"'} />{`,
    `}<O c={'"wallets"'} />{`: {
      `}<O c={'"principal"'} />{`: { `}<O c={'"label"'} />{`: `}<O c={'"PIX Principal"'} />{`, `}<O c={'"available"'} />{`: `}<B c={'950.00'} />{` },
      `}<O c={'"secundaria"'} />{`: { `}<O c={'"label"'} />{`: `}<O c={'"PIX Plus"'} />{`, `}<O c={'"available"'} />{`: `}<B c={'300.00'} />{` }
    }
  },
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_8xK2mNpQ"'} />{`,
  `}<O c={'"timestamp"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['data.available', 'number', pt ? 'Saldo disponível para saque — soma das duas carteiras (R$)' : 'Balance available for withdrawal — sum of both wallets (BRL)'],
              ['data.pending', 'number', pt ? 'Saldo aguardando liberação (R$)' : 'Balance pending release (BRL)'],
              ['data.currency', 'string', pt ? 'Sempre "BRL"' : 'Always "BRL"'],
              ['data.wallets.principal.available', 'number', pt ? 'Saldo disponível na carteira PIX Principal' : 'Available balance in the PIX Principal wallet'],
              ['data.wallets.secundaria.available', 'number', pt ? 'Saldo disponível na carteira PIX Plus' : 'Available balance in the PIX Plus wallet'],
            ].map(([f, t, d]) => (
              <tr key={f} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">{f}</code></td>
                <td className="px-4 py-3"><code className="text-xs text-foreground/50">{t}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Divider />

      {/* ── Perfil ──────────────────────────────────────────────── */}
      <SectionTitle id="profile">
        {pt ? 'Perfil' : 'Profile'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Retorna os dados cadastrais do titular da conta. O CPF é retornado mascarado por segurança.'
          : 'Returns the account holder registration data. The CPF is returned masked for security.'}
      </p>

      <EndpointTitle
        method="GET"
        path="/api/v2/profile"
        title={pt ? 'Consultar perfil' : 'Get profile'}
      />

      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-foreground/50">{pt ? 'Escopo necessário:' : 'Required scope:'}</span>
        <code className="rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]">profile.read</code>
      </div>

      <TerminalBlock filename="profile.sh">
        {`curl -X GET ${BASE}/profile \\
  -H `}<O c={'"Authorization: Bearer sk_live_•••"'} />{`

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"data"'} />{`: {
    `}<O c={'"name"'} />{`: `}<O c={'"João Silva"'} />{`,
    `}<O c={'"document"'} />{`: `}<O c={'"***.456.789-**"'} />{`,
    `}<O c={'"email"'} />{`: `}<O c={'"joao@exemplo.com.br"'} />{`,
    `}<O c={'"status"'} />{`: `}<O c={'"active"'} />{`,
    `}<O c={'"kyc_status"'} />{`: `}<O c={'"approved"'} />{`
  },
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_3pLxNrQv"'} />{`,
  `}<O c={'"timestamp"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <Divider />

      {/* ── Cobrar PIX ──────────────────────────────────────────── */}
      <SectionTitle id="cashin">
        {pt ? 'Cobrar PIX' : 'Receive PIX'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Cria uma cobrança PIX (QR Code dinâmico). O pagador escaneia o QR Code para realizar o pagamento. Após a confirmação, um webhook é disparado.'
          : 'Creates a PIX charge (dynamic QR Code). The payer scans the QR Code to complete the payment. After confirmation, a webhook is triggered.'}
      </p>

      <EndpointTitle
        method="POST"
        path="/api/v2/transactions/cashin"
        title={pt ? 'Criar cobrança PIX' : 'Create PIX charge'}
      />

      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-foreground/50">{pt ? 'Escopo necessário:' : 'Required scope:'}</span>
        <code className="rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]">pix.receive</code>
      </div>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="amount" type="number" required desc={pt ? 'Valor em reais (ex: 100.00)' : 'Amount in BRL (e.g. 100.00)'} />
            <ParamRow name="external_id" type="string" required={false} desc={pt ? 'ID único da cobrança no seu sistema (idempotência)' : 'Unique charge ID in your system (idempotency)'} />
            <ParamRow name="description" type="string" required={false} desc={pt ? 'Descrição exibida ao pagador' : 'Description shown to payer'} />
            <ParamRow name="currency" type="string" required={false} desc={pt ? 'Sempre "BRL" (padrão)' : 'Always "BRL" (default)'} />
            <ParamRow name="wallet" type="string" required={false} desc={pt ? "Carteira que recebe o PIX: 'principal' (PIX Principal) ou 'secundaria' (PIX Plus). Padrão: principal" : "Wallet that receives the PIX: 'principal' (PIX Principal) or 'secundaria' (PIX Plus). Default: principal"} />
            <ParamRow name="webhook_url" type="string" required={false} desc={pt ? 'URL https que recebe o cashin.confirmed desta cobrança (não pode apontar pra IP privado/local). Se omitido, usa o webhook padrão cadastrado no app.' : 'HTTPS URL that receives this charge’s cashin.confirmed (cannot point to a private/local IP). If omitted, uses the app’s default registered webhook.'} />
          </tbody>
        </table>
      </div>

      <p className="mb-4 text-sm text-foreground/60">
        {pt
          ? 'As duas carteiras têm saldos separados — um cashin em secundaria credita só o saldo de secundaria. Se seu app não precisa distinguir as duas, não envie wallet: o padrão (principal) mantém o comportamento de sempre.'
          : "The two wallets have separate balances — a cashin in secundaria only credits the secundaria balance. If your app doesn't need to distinguish between them, omit wallet: the default (principal) keeps the usual behavior."}
      </p>

      <p className="mb-4 text-sm text-foreground/60">
        {pt
          ? <><code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> é opcional. Se você não enviar, a notificação de <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">cashin.confirmed</code> vai pro webhook padrão cadastrado no seu app. Se enviar, essa cobrança específica notifica só a URL informada — útil pra rotear o retorno por pedido/cliente sem precisar trocar a config global do app.</>
          : <>The <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> field is optional. If omitted, the <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">cashin.confirmed</code> notification goes to your app's default registered webhook. If provided, only this charge notifies the given URL — useful for routing callbacks per order/customer without changing the app's global config.</>}
      </p>

      <TerminalBlock filename="criar-cobranca.sh">
        {`curl -X POST ${BASE}/transactions/cashin \\
  -H `}<O c={'"Authorization: Bearer sk_live_•••"'} />{` \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<O c={'"amount"'} />{`: `}<B c={'250.00'} />{`,
    `}<O c={'"external_id"'} />{`: `}<O c={'"pedido_1042"'} />{`,
    `}<O c={'"description"'} />{`: `}<O c={'"Pedido #1042 — Loja ABC"'} />{`,
    `}<O c={'"wallet"'} />{`: `}<O c={'"secundaria"'} />{`,
    `}<O c={'"webhook_url"'} />{`: `}<O c={'"https://sualoja.com/webhooks/laranjapay"'} />{`
  }'

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"transaction_id"'} />{`: `}<O c={'"txn_9Km3xPqR"'} />{`,
  `}<O c={'"external_id"'} />{`: `}<O c={'"pedido_1042"'} />{`,
  `}<O c={'"amount"'} />{`: `}<B c={'250.00'} />{`,
  `}<O c={'"fee"'} />{`: `}<B c={'2.49'} />{`,
  `}<O c={'"currency"'} />{`: `}<O c={'"BRL"'} />{`,
  `}<O c={'"payment_method"'} />{`: `}<O c={'"pix"'} />{`,
  `}<O c={'"payment_info"'} />{`: {
    `}<O c={'"qrcode"'} />{`: `}<O c={'"00020126580014br.gov.bcb.pix..."'} />{`,
    `}<O c={'"expiration"'} />{`: `}<B c={'3600'} />{`,
    `}<O c={'"expires_at"'} />{`: `}<O c={'"2026-06-17T15:30:00.000Z"'} />{`
  },
  `}<O c={'"status"'} />{`: `}<O c={'"pending_payment"'} />{`,
  `}<O c={'"wallet"'} />{`: `}<O c={'"secundaria"'} />{`,
  `}<O c={'"postback_url"'} />{`: `}<O c={'"https://sualoja.com/webhooks/laranjapay"'} />{`,
  `}<O c={'"created_at"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <Divider />

      {/* ── Enviar PIX ──────────────────────────────────────────── */}
      <SectionTitle id="cashout">
        {pt ? 'Enviar PIX' : 'Send PIX'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Envia um PIX para uma chave de destino. Esta operação requer assinatura HMAC para maior segurança. O cashout é processado de forma assíncrona e retorna 202 Accepted.'
          : 'Sends a PIX to a destination key. This operation requires HMAC signature for additional security. Cashout is processed asynchronously and returns 202 Accepted.'}
      </p>

      <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
        <p className="text-sm font-semibold text-amber-400 mb-1">
          {pt ? 'Assinatura obrigatória' : 'Signature required'}
        </p>
        <p className="text-sm text-foreground/70">
          {pt
            ? 'Cashouts exigem os headers X-Signature (HMAC-SHA256), X-Timestamp (Unix) e X-Nonce (UUID único por requisição). Veja a seção de Segurança abaixo.'
            : 'Cashouts require headers X-Signature (HMAC-SHA256), X-Timestamp (Unix) and X-Nonce (unique UUID per request). See the Security section below.'}
        </p>
      </div>

      <EndpointTitle
        method="POST"
        path="/api/v2/transactions/cashout"
        title={pt ? 'Enviar PIX para chave' : 'Send PIX to key'}
      />

      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-foreground/50">{pt ? 'Escopo necessário:' : 'Required scope:'}</span>
        <code className="rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]">pix.send</code>
      </div>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="external_id" type="string" required desc={pt ? 'ID único da transferência no seu sistema' : 'Unique transfer ID in your system'} />
            <ParamRow name="amount" type="number" required desc={pt ? 'Valor em reais (ex: 50.00)' : 'Amount in BRL (e.g. 50.00)'} />
            <ParamRow name="key" type="string" required desc={pt ? 'Chave PIX do destinatário (CPF, e-mail, telefone ou aleatória)' : 'Recipient PIX key (CPF, email, phone or random)'} />
            <ParamRow name="key_type" type="string" required={false} desc={pt ? 'Tipo da chave: cpf, email, phone, random (padrão: random)' : 'Key type: cpf, email, phone, random (default: random)'} />
            <ParamRow name="name" type="string" required desc={pt ? 'Nome do destinatário' : 'Recipient name'} />
            <ParamRow name="description" type="string" required={false} desc={pt ? 'Descrição do pagamento' : 'Payment description'} />
            <ParamRow name="wallet" type="string" required={false} desc={pt ? "De qual carteira sai o PIX: 'principal' (PIX Principal) ou 'secundaria' (PIX Plus). Padrão: principal" : "Which wallet the PIX is sent from: 'principal' (PIX Principal) or 'secundaria' (PIX Plus). Default: principal"} />
          </tbody>
        </table>
      </div>

      <p className="mb-4 text-sm text-foreground/60">
        {pt
          ? 'Um cashout em wallet: "secundaria" só pode sacar do saldo de secundaria — se INSUFFICIENT_FUNDS ocorrer, é porque a carteira escolhida está sem saldo, mesmo que a outra tenha saldo de sobra. Confira o saldo da carteira certa (GET /api/v2/balance) antes de enviar.'
          : 'A cashout with wallet: "secundaria" can only draw from the secundaria balance — if INSUFFICIENT_FUNDS occurs, it means the chosen wallet is short, even if the other one has plenty of balance. Check the right wallet\'s balance (GET /api/v2/balance) before sending.'}
      </p>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Header</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['X-Signature', pt ? 'HMAC-SHA256 do payload assinado com sua signing key' : 'HMAC-SHA256 of payload signed with your signing key'],
              ['X-Timestamp', pt ? 'Unix timestamp (segundos) da requisição' : 'Unix timestamp (seconds) of the request'],
              ['X-Nonce', pt ? 'UUID único por requisição (evita replay attacks)' : 'UUID unique per request (prevents replay attacks)'],
            ].map(([h, d]) => (
              <tr key={h} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">{h}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="enviar-pix.sh">
        {`TIMESTAMP=$(date +%s)
NONCE=$(uuidgen)
PAYLOAD='{"external_id":"saque_001","amount":50.00,"key":"joao@email.com","key_type":"email","name":"João Silva","wallet":"principal"}'
SIG=$(echo -n "$`}{`{TIMESTAMP}.$`}{`{NONCE}.$`}{`{PAYLOAD}" | \\
  openssl dgst -sha256 -hmac "$SIGNING_KEY" -hex | awk '{print $2}')

curl -X POST ${BASE}/transactions/cashout \\
  -H `}<O c={'"Authorization: Bearer sk_live_•••"'} />{` \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -H `}<O c={'"X-Signature: $SIG"'} />{` \\
  -H `}<O c={'"X-Timestamp: $TIMESTAMP"'} />{` \\
  -H `}<O c={'"X-Nonce: $NONCE"'} />{` \\
  -d `}<O c={"'$PAYLOAD'"} />{`

`}<G c={`# 202 Accepted`} />{`
{
  `}<O c={'"transaction_id"'} />{`: `}<O c={'"txn_7NpXqRmL"'} />{`,
  `}<O c={'"external_id"'} />{`: `}<O c={'"saque_001"'} />{`,
  `}<O c={'"amount"'} />{`: `}<B c={'50.00'} />{`,
  `}<O c={'"fee"'} />{`: `}<B c={'1.99'} />{`,
  `}<O c={'"currency"'} />{`: `}<O c={'"BRL"'} />{`,
  `}<O c={'"status"'} />{`: `}<O c={'"processing"'} />{`,
  `}<O c={'"wallet"'} />{`: `}<O c={'"principal"'} />{`,
  `}<O c={'"created_at"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </TerminalBlock>

      <Divider />

      {/* ── Transações ──────────────────────────────────────────── */}
      <SectionTitle id="transactions">
        {pt ? 'Transações' : 'Transactions'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Lista o histórico de transações com suporte a filtros, paginação e busca por ID.'
          : 'Lists transaction history with support for filters, pagination and ID lookup.'}
      </p>

      <EndpointTitle
        method="POST"
        path="/api/v2/account/transactions/list"
        title={pt ? 'Listar transações' : 'List transactions'}
      />

      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-foreground/50">{pt ? 'Escopo necessário:' : 'Required scope:'}</span>
        <code className="rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]">transactions.read</code>
      </div>

      <div className="mb-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Campo' : 'Field'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Tipo</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Obrigatório' : 'Required'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            <ParamRow name="page" type="number" required={false} desc={pt ? 'Número da página (padrão: 1)' : 'Page number (default: 1)'} />
            <ParamRow name="page_size" type="number" required={false} desc={pt ? 'Itens por página: máx 100 (padrão: 20)' : 'Items per page: max 100 (default: 20)'} />
            <ParamRow name="type" type="string" required={false} desc={pt ? '"cashin" ou "cashout"' : '"cashin" or "cashout"'} />
            <ParamRow name="status" type="string" required={false} desc={pt ? 'Filtro por status (ex: confirmed, processing, failed)' : 'Filter by status (e.g. confirmed, processing, failed)'} />
            <ParamRow name="from_date" type="string" required={false} desc={pt ? 'Data inicial ISO 8601 (ex: 2026-01-01)' : 'Start date ISO 8601 (e.g. 2026-01-01)'} />
            <ParamRow name="to_date" type="string" required={false} desc={pt ? 'Data final ISO 8601' : 'End date ISO 8601'} />
            <ParamRow name="transaction_id" type="string" required={false} desc={pt ? 'Busca por ID interno da transação' : 'Lookup by internal transaction ID'} />
            <ParamRow name="external_id" type="string" required={false} desc={pt ? 'Busca pelo seu ID externo' : 'Lookup by your external ID'} />
          </tbody>
        </table>
      </div>

      <TerminalBlock filename="listar-transacoes.sh">
        {`curl -X POST ${BASE}/account/transactions/list \\
  -H `}<O c={'"Authorization: Bearer sk_live_•••"'} />{` \\
  -H `}<O c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<O c={'"page"'} />{`: `}<B c={'1'} />{`,
    `}<O c={'"page_size"'} />{`: `}<B c={'10'} />{`,
    `}<O c={'"type"'} />{`: `}<O c={'"cashin"'} />{`,
    `}<O c={'"status"'} />{`: `}<O c={'"confirmed"'} />{`,
    `}<O c={'"from_date"'} />{`: `}<O c={'"2026-06-01"'} />{`
  }'

`}<G c={`# 200 OK`} />{`
{
  `}<O c={'"success"'} />{`: `}<B c={'true'} />{`,
  `}<O c={'"data"'} />{`: [
    {
      `}<O c={'"id"'} />{`: `}<O c={'"txn_9Km3xPqR"'} />{`,
      `}<O c={'"type"'} />{`: `}<O c={'"cashin"'} />{`,
      `}<O c={'"amount"'} />{`: `}<B c={'250.00'} />{`,
      `}<O c={'"fee"'} />{`: `}<B c={'2.49'} />{`,
      `}<O c={'"status"'} />{`: `}<O c={'"confirmed"'} />{`,
      `}<O c={'"external_id"'} />{`: `}<O c={'"pedido_1042"'} />{`,
      `}<O c={'"created_at"'} />{`: `}<O c={'"2026-06-17T14:30:00.000Z"'} />{`
    }
  ],
  `}<O c={'"pagination"'} />{`: {
    `}<O c={'"page"'} />{`: `}<B c={'1'} />{`,
    `}<O c={'"page_size"'} />{`: `}<B c={'10'} />{`,
    `}<O c={'"total"'} />{`: `}<B c={'47'} />{`,
    `}<O c={'"total_pages"'} />{`: `}<B c={'5'} />{`
  }
}`}
      </TerminalBlock>

      <Divider />

      {/* ── Webhooks ─────────────────────────────────────────────── */}
      <SectionTitle id="webhooks">Webhooks</SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'A LaranjaPay envia notificações HTTP para o webhook_url configurado no seu aplicativo quando eventos importantes ocorrem.'
          : 'LaranjaPay sends HTTP notifications to the webhook_url configured in your app when important events occur.'}
      </p>

      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? <>Pra <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">cashin.confirmed</code>, você pode sobrepor o destino por requisição: se a cobrança foi criada com <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> no body, a notificação vai só pra essa URL — não pro webhook padrão do app. Sem <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> na criação, usa o padrão normalmente. A assinatura HMAC continua usando a signing key do seu app nos dois casos.</>
          : <>For <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">cashin.confirmed</code>, you can override the destination per request: if the charge was created with <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> in the body, the notification goes only to that URL — not to the app's default webhook. Without <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-[#E25A12]">webhook_url</code> at creation, it falls back to the default. HMAC signing still uses your app's signing key in both cases.</>}
      </p>

      <div className="mb-6 grid gap-3">
        {[
          { event: 'cashin.confirmed', desc: pt ? 'PIX recebido e confirmado' : 'PIX received and confirmed' },
          { event: 'cashin.expired', desc: pt ? 'Cobrança expirou sem pagamento' : 'Charge expired without payment' },
          { event: 'cashout.confirmed', desc: pt ? 'Transferência PIX processada com sucesso' : 'PIX transfer processed successfully' },
          { event: 'cashout.failed', desc: pt ? 'Transferência falhou ou foi rejeitada' : 'Transfer failed or was rejected' },
        ].map((e) => (
          <div key={e.event} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
            <code className="text-sm text-[#E25A12] font-mono shrink-0">{e.event}</code>
            <span className="text-sm text-foreground/70">{e.desc}</span>
          </div>
        ))}
      </div>

      <TerminalBlock filename="webhook-payload.json">
        {`{
  `}<O c={'"event"'} />{`: `}<O c={'"cashin.confirmed"'} />{`,
  `}<O c={'"transaction_id"'} />{`: `}<O c={'"txn_9Km3xPqR"'} />{`,
  `}<O c={'"external_id"'} />{`: `}<O c={'"pedido_1042"'} />{`,
  `}<O c={'"amount"'} />{`: `}<B c={'250.00'} />{`,
  `}<O c={'"fee"'} />{`: `}<B c={'2.49'} />{`,
  `}<O c={'"net"'} />{`: `}<B c={'247.51'} />{`,
  `}<O c={'"currency"'} />{`: `}<O c={'"BRL"'} />{`,
  `}<O c={'"status"'} />{`: `}<O c={'"confirmed"'} />{`,
  `}<O c={'"confirmed_at"'} />{`: `}<O c={'"2026-06-17T14:35:12.000Z"'} />{`
}`}
      </TerminalBlock>

      <p className="mt-4 text-sm text-foreground/60">
        {pt
          ? 'Seu servidor deve retornar HTTP 200 para confirmar o recebimento. Sem confirmação, a LaranjaPay tentará novamente até 5 vezes com backoff exponencial.'
          : 'Your server must return HTTP 200 to confirm receipt. Without confirmation, LaranjaPay will retry up to 5 times with exponential backoff.'}
      </p>

      <Divider />

      {/* ── Erros ───────────────────────────────────────────────── */}
      <SectionTitle id="errors">
        {pt ? 'Erros' : 'Errors'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Erros retornam um objeto JSON com code e message. Use o campo code para tratamento programático.'
          : 'Errors return a JSON object with code and message. Use the code field for programmatic handling.'}
      </p>

      <TerminalBlock filename="erro.json">
        {`{
  `}<O c={'"success"'} />{`: `}<B c={'false'} />{`,
  `}<O c={'"error"'} />{`: {
    `}<O c={'"code"'} />{`: `}<O c={'"INSUFFICIENT_FUNDS"'} />{`,
    `}<O c={'"message"'} />{`: `}<O c={'"Saldo insuficiente para realizar o saque."'} />{`
  },
  `}<O c={'"request_id"'} />{`: `}<O c={'"req_4xVpQnRm"'} />{`
}`}
      </TerminalBlock>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">HTTP</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">Code</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Descrição' : 'Description'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['401', 'UNAUTHORIZED', pt ? 'Token inválido ou expirado' : 'Invalid or expired token'],
              ['403', 'FORBIDDEN', pt ? 'Escopo insuficiente ou IP não permitido' : 'Insufficient scope or IP not allowed'],
              ['401', 'MISSING_SIGNATURE', pt ? 'Headers de assinatura ausentes' : 'Signature headers missing'],
              ['401', 'INVALID_SIGNATURE', pt ? 'Assinatura HMAC inválida' : 'Invalid HMAC signature'],
              ['401', 'REPLAY_DETECTED', pt ? 'Nonce já utilizado (replay attack)' : 'Nonce already used (replay attack)'],
              ['401', 'INVALID_TIMESTAMP', pt ? 'Timestamp fora do intervalo de ±5 min' : 'Timestamp outside ±5 min window'],
              ['400', 'MISSING_REQUIRED_FIELD', pt ? 'Campo obrigatório ausente ou inválido' : 'Required field missing or invalid'],
              ['422', 'INVALID_AMOUNT', pt ? 'Valor inválido ou negativo' : 'Invalid or negative amount'],
              ['422', 'INVALID_WALLET', pt ? "wallet inválida (aceita apenas 'principal' ou 'secundaria')" : "Invalid wallet (only 'principal' or 'secundaria' accepted)"],
              ['422', 'INSUFFICIENT_FUNDS', pt ? 'Saldo insuficiente na carteira (wallet) escolhida para o cashout' : 'Insufficient balance in the wallet chosen for the cashout'],
              ['409', 'DUPLICATE_EXTERNAL_ID', pt ? 'external_id já utilizado' : 'external_id already used'],
              ['422', 'INVALID_PIX_KEY', pt ? 'Chave PIX inválida ou não encontrada' : 'Invalid or not found PIX key'],
              ['403', 'NOT_VERIFIED', pt ? 'Conta sem KYC aprovado' : 'Account without approved KYC'],
              ['422', 'PAYMENT_REJECTED', pt ? 'Pagamento rejeitado pelo PSP' : 'Payment rejected by PSP'],
              ['502', 'PAYMENT_PROVIDER_ERROR', pt ? 'Erro na instituição financeira' : 'Financial institution error'],
            ].map(([status, code, desc]) => (
              <tr key={code} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3">
                  <span className={`text-xs font-mono font-bold ${
                    status === '200' ? 'text-emerald-400' :
                    status?.startsWith('4') ? 'text-amber-400' : 'text-red-400'
                  }`}>{status}</span>
                </td>
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12]">{code}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Divider />

      {/* ── Escopos ─────────────────────────────────────────────── */}
      <SectionTitle id="scopes">
        {pt ? 'Escopos' : 'Scopes'}
      </SectionTitle>
      <p className="text-foreground/70 leading-relaxed mb-4">
        {pt
          ? 'Cada aplicativo tem um conjunto de escopos que determinam quais operações ele pode executar. Configure os escopos ao criar o aplicativo no painel.'
          : 'Each app has a set of scopes that determine which operations it can perform. Configure scopes when creating the app in the dashboard.'}
      </p>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Escopo' : 'Scope'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Permissão' : 'Permission'}</th>
              <th className="px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide">{pt ? 'Endpoints' : 'Endpoints'}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['balance.read', pt ? 'Consultar saldo' : 'Read balance', 'GET /v2/balance'],
              ['profile.read', pt ? 'Consultar perfil' : 'Read profile', 'GET /v2/profile'],
              ['pix.receive', pt ? 'Criar cobranças PIX' : 'Create PIX charges', 'POST /v2/transactions/cashin'],
              ['pix.send', pt ? 'Enviar PIX' : 'Send PIX', 'POST /v2/transactions/cashout'],
              ['transactions.read', pt ? 'Listar transações' : 'List transactions', 'POST /v2/account/transactions/list'],
            ].map(([scope, perm, endpoint]) => (
              <tr key={scope} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3"><code className="text-xs text-[#E25A12] font-mono">{scope}</code></td>
                <td className="px-4 py-3 text-sm text-foreground/70">{perm}</td>
                <td className="px-4 py-3"><code className="text-xs text-foreground/50 font-mono">{endpoint}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-6">
        <p className="text-base font-semibold text-foreground mb-2">
          {pt ? 'Pronto para começar?' : 'Ready to get started?'}
        </p>
        <p className="text-sm text-foreground/70 mb-4">
          {pt
            ? 'Crie sua conta, gere suas credenciais de API e comece a integrar em minutos.'
            : 'Create your account, generate your API credentials, and start integrating in minutes.'}
        </p>
        <Link
          to="/auth"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]"
        >
          {pt ? 'Criar conta grátis' : 'Create free account'} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

    </div>
  );
}

/* ─── Page ───────────────────────────────────────────────────────────── */
function DocsPage() {
  const [lang, setLang] = useState<Lang>('pt');
  const [activeSection, setActiveSection] = useState('intro');
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const ids = SECTIONS.map((s) => s.id);
    const observers: IntersectionObserver[] = [];

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: 0 },
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });

    observerRef.current = obs;
    return () => obs.disconnect();
  }, []);

  return (
    <div className="lp-cinematic dark min-h-screen bg-[#050505] text-white">
      <Navbar lang={lang} setLang={setLang} />

      {/* Banner hero cinematográfico */}
      <div className="relative isolate overflow-hidden">
        <img
          src="/images/produtos-banner.png"
          alt="Documentação da API LaranjaPay"
          className="h-[240px] w-full object-cover sm:h-[280px]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/50 to-transparent" />
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-end px-5 pb-8">
          <div className="mx-auto w-full max-w-7xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#ff8a3d]/25 bg-[#ff8a3d]/[0.08] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff8a3d]">
              <BookOpen className="h-3.5 w-3.5" /> {lang === 'pt' ? 'API pública' : 'Public API'}
            </div>
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {lang === 'pt' ? 'Documentação da API' : 'API Documentation'}
            </h1>
            <p className="mt-2 max-w-lg text-[14.5px] text-white/60">
              {lang === 'pt'
                ? 'Receba, envie e concilie pagamentos PIX direto no seu sistema. REST + JSON, autenticação OAuth2.'
                : 'Receive, send and reconcile PIX payments straight from your system. REST + JSON, OAuth2 auth.'}
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 pt-10 pb-0">
        <div className="flex gap-12">
          <Sidebar lang={lang} active={activeSection} />
          <Content lang={lang} />
        </div>
      </div>

      <Footer lang={lang} />
    </div>
  );
}
