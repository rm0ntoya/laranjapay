import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, Menu, X } from 'lucide-react'

type Method = 'GET' | 'POST' | 'DELETE'

const SECTIONS = [
  { id: 'intro', label: 'Introdução' },
  { id: 'auth', label: 'Autenticação' },
  { id: 'balance', label: 'Saldo' },
  { id: 'profile', label: 'Perfil' },
  { id: 'cashin', label: 'Cash-in / Receber' },
  { id: 'cashout', label: 'Cash-out / Enviar' },
  { id: 'transactions', label: 'Transações' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'errors', label: 'Erros' },
  { id: 'scopes', label: 'Escopos' },
]

function CodeBlock({ filename, children }: { filename: string; children: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] shadow-2xl">
      <div className="flex items-center gap-2 bg-[#1e1e1e] px-4 py-2.5">
        <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
        <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
        <span className="h-3 w-3 rounded-full bg-[#28C840]" />
        <span className="mx-auto font-mono text-[11px] tracking-wide text-white/35">{filename}</span>
      </div>
      <pre className="overflow-x-auto bg-[#141414] px-4 py-4 font-mono text-[12.5px] leading-relaxed text-white/80">
        {children}
      </pre>
    </div>
  )
}

function MethodBadge({ method }: { method: Method }) {
  const cls =
    method === 'GET'
      ? 'bg-sky-500/15 text-sky-400 border-sky-500/25'
      : method === 'POST'
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
        : 'bg-red-500/15 text-red-400 border-red-500/25'
  return <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>{method}</span>
}

function ParamsTable({ rows }: { rows: { name: string; type: string; required: boolean; desc: string }[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-white/[0.08] bg-white/[0.02] text-white/40">
            <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Campo</th>
            <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Tipo</th>
            <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Obrigatório</th>
            <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Descrição</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-white/[0.05] last:border-0">
              <td className="px-4 py-2.5 font-mono text-[#ff8a3d]">{r.name}</td>
              <td className="px-4 py-2.5 text-white/50">{r.type}</td>
              <td className="px-4 py-2.5">
                {r.required ? (
                  <span className="text-emerald-400">sim</span>
                ) : (
                  <span className="text-white/30">não</span>
                )}
              </td>
              <td className="px-4 py-2.5 text-white/60">{r.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-24 text-xl font-semibold tracking-tight text-white">
      {children}
    </h2>
  )
}

function Section({ children }: { children: ReactNode }) {
  return <section className="space-y-4 border-t border-white/[0.06] pt-10 first:border-0 first:pt-0">{children}</section>
}

export default function DocsPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  return (
    <main className="min-h-screen bg-[#050505] text-white">
      {/* Top bar */}
      <div className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/60 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-white/50 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-7 w-7 rounded-lg" />
            <span className="text-[15px] font-medium tracking-tight">LaranjaPay</span>
          </Link>
          <button
            onClick={() => setMobileNavOpen((v) => !v)}
            className="grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/[0.05] lg:hidden"
            aria-label="Seções"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
        {mobileNavOpen && (
          <div className="border-t border-white/[0.06] px-4 py-3 lg:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  onClick={() => setMobileNavOpen(false)}
                  className="shrink-0 rounded-full border border-white/[0.08] px-3 py-1.5 text-[12.5px] font-medium text-white/60 hover:text-white"
                >
                  {s.label}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Banner hero */}
      <div className="relative isolate overflow-hidden">
        <img src="/images/produtos-banner.png" alt="Documentação da API LaranjaPay" className="h-[220px] w-full object-cover sm:h-[260px]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/40 to-transparent" />
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-end px-4 pb-8 sm:px-6">
          <div className="mx-auto w-full max-w-6xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#ff8a3d]/25 bg-[#ff8a3d]/[0.08] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff8a3d]">
              <BookOpen className="h-3.5 w-3.5" /> API pública
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Documentação da API</h1>
            <p className="mt-2 max-w-lg text-[14.5px] text-white/60">
              Receba, envie e concilie pagamentos PIX direto no seu sistema. REST + JSON, autenticação OAuth2.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
          {/* Sidebar desktop */}
          <aside className="hidden lg:block">
            <nav className="sticky top-24 space-y-0.5">
              <p className="mb-2 px-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/30">Seções</p>
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="block rounded-lg px-3 py-2 text-[13.5px] font-medium text-white/55 transition-colors hover:bg-white/[0.04] hover:text-white"
                >
                  {s.label}
                </a>
              ))}
            </nav>
          </aside>

          {/* Content */}
          <div className="min-w-0 space-y-10">
            <Section>
              <SectionTitle id="intro">Introdução</SectionTitle>
              <p className="text-[14.5px] leading-relaxed text-white/60">
                A API da LaranjaPay permite criar cobranças PIX, enviar pagamentos, consultar saldo e extrato, e
                receber notificações em tempo real via webhook — tudo via REST + JSON.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { k: 'Base URL', v: 'api.laranjapay.com' },
                  { k: 'Formato', v: 'JSON' },
                  { k: 'Autenticação', v: 'OAuth2 Bearer' },
                  { k: 'Versão', v: 'v2' },
                ].map((f) => (
                  <div key={f.k} className="rounded-2xl border border-white/[0.08] bg-black/40 p-3.5 backdrop-blur-xl">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-white/35">{f.k}</p>
                    <p className="mt-1 text-[13.5px] font-semibold text-white">{f.v}</p>
                  </div>
                ))}
              </div>
            </Section>

            <Section>
              <SectionTitle id="auth">Autenticação</SectionTitle>
              <p className="text-[14.5px] leading-relaxed text-white/60">
                A API usa OAuth2 com o fluxo <code className="text-[#ff8a3d]">client_credentials</code>. Use seu Client
                ID e Client Secret (gerados em Configurações → API) para obter um access token. O token expira em 1 hora.
              </p>
              <CodeBlock filename="POST /oauth/token">
{`curl -X POST https://api.laranjapay.com/oauth/token \\
  -H "Content-Type: application/json" \\
  -d '{
    "grant_type": "client_credentials",
    "client_id": "app_8f2a1c4e",
    "client_secret": "sk_live_••••••••"
  }'

# Resposta
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 3600
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="balance">Saldo</SectionTitle>
              <div className="flex items-center gap-2">
                <MethodBadge method="GET" />
                <code className="font-mono text-[13.5px] text-white/70">/v2/balance</code>
              </div>
              <p className="text-[14.5px] leading-relaxed text-white/60">Consulta o saldo disponível e pendente da conta.</p>
              <CodeBlock filename="GET /v2/balance">
{`# Resposta
{
  "availableCents": 1245090,
  "pendingCents": 189000,
  "currency": "BRL"
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="profile">Perfil</SectionTitle>
              <div className="flex items-center gap-2">
                <MethodBadge method="GET" />
                <code className="font-mono text-[13.5px] text-white/70">/v2/profile</code>
              </div>
              <p className="text-[14.5px] leading-relaxed text-white/60">Retorna os dados cadastrais do titular da conta.</p>
              <CodeBlock filename="GET /v2/profile">
{`# Resposta
{
  "name": "Ruan Pablo",
  "document": "123.456.789-00",
  "email": "ruan@laranjapay.com",
  "verified": true
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="cashin">Cash-in / Receber</SectionTitle>
              <div className="flex items-center gap-2">
                <MethodBadge method="POST" />
                <code className="font-mono text-[13.5px] text-white/70">/v2/cashin</code>
              </div>
              <p className="text-[14.5px] leading-relaxed text-white/60">Cria uma cobrança PIX (QR code + copia e cola).</p>
              <ParamsTable
                rows={[
                  { name: 'amountCents', type: 'number', required: true, desc: 'Valor em centavos' },
                  { name: 'description', type: 'string', required: false, desc: 'Descrição da cobrança' },
                  { name: 'expiresIn', type: 'number', required: false, desc: 'Expiração em segundos' },
                ]}
              />
              <CodeBlock filename="POST /v2/cashin">
{`{
  "amountCents": 4990,
  "description": "Assinatura Pro"
}

# Resposta
{
  "id": "ch_9f2a1c4e",
  "qrCode": "00020126...",
  "copyPaste": "00020126580014br.gov.bcb.pix...",
  "status": "pending"
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="cashout">Cash-out / Enviar</SectionTitle>
              <div className="flex items-center gap-2">
                <MethodBadge method="POST" />
                <code className="font-mono text-[13.5px] text-white/70">/v2/cashout</code>
              </div>
              <p className="text-[14.5px] leading-relaxed text-white/60">Envia um pagamento PIX para uma chave.</p>
              <ParamsTable
                rows={[
                  { name: 'amountCents', type: 'number', required: true, desc: 'Valor em centavos' },
                  { name: 'pixKey', type: 'string', required: true, desc: 'Chave PIX de destino' },
                  { name: 'description', type: 'string', required: false, desc: 'Descrição da transferência' },
                ]}
              />
              <CodeBlock filename="POST /v2/cashout">
{`{
  "amountCents": 120000,
  "pixKey": "carlos.mendes@gmail.com"
}

# Resposta
{
  "id": "co_3d1b8a2f",
  "status": "processing"
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="transactions">Transações</SectionTitle>
              <div className="flex items-center gap-2">
                <MethodBadge method="GET" />
                <code className="font-mono text-[13.5px] text-white/70">/v2/transactions</code>
              </div>
              <p className="text-[14.5px] leading-relaxed text-white/60">Lista o extrato paginado da conta.</p>
              <ParamsTable
                rows={[
                  { name: 'page', type: 'number', required: false, desc: 'Página (padrão 1)' },
                  { name: 'perPage', type: 'number', required: false, desc: 'Itens por página (máx. 100)' },
                  { name: 'type', type: 'string', required: false, desc: 'cashin | cashout | transfer' },
                ]}
              />
            </Section>

            <Section>
              <SectionTitle id="webhooks">Webhooks</SectionTitle>
              <p className="text-[14.5px] leading-relaxed text-white/60">
                A cada evento (pagamento confirmado, saque concluído, etc.) enviamos um POST para a URL configurada,
                assinado com HMAC-SHA256 no header <code className="text-[#ff8a3d]">X-LaranjaPay-Signature</code>.
                Valide a assinatura antes de processar o payload.
              </p>
              <CodeBlock filename="POST {seu_webhook_url}">
{`Headers:
  X-LaranjaPay-Signature: sha256=8f2a1c4e...

Body:
{
  "event": "cashin.paid",
  "data": { "id": "ch_9f2a1c4e", "amountCents": 4990 }
}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle id="errors">Erros</SectionTitle>
              <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.02] text-white/40">
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Status</th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Código</th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wide">Descrição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['401', 'invalid_token', 'Token expirado ou inválido'],
                      ['403', 'forbidden_scope', 'Aplicativo sem permissão para este recurso'],
                      ['404', 'not_found', 'Recurso não encontrado'],
                      ['422', 'validation_error', 'Campos inválidos ou ausentes'],
                      ['429', 'rate_limited', 'Limite de requisições excedido'],
                      ['500', 'internal_error', 'Erro interno — tente novamente'],
                    ].map(([status, code, desc]) => (
                      <tr key={code} className="border-b border-white/[0.05] last:border-0">
                        <td className="px-4 py-2.5 font-mono text-red-400">{status}</td>
                        <td className="px-4 py-2.5 font-mono text-white/70">{code}</td>
                        <td className="px-4 py-2.5 text-white/50">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section>
              <SectionTitle id="scopes">Escopos</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { s: 'pix.receive', d: 'Criar cobranças PIX (cash-in)' },
                  { s: 'pix.send', d: 'Enviar pagamentos PIX (cash-out)' },
                  { s: 'balance.read', d: 'Consultar saldo da conta' },
                  { s: 'transactions.read', d: 'Consultar extrato/transações' },
                  { s: 'profile.read', d: 'Consultar dados cadastrais' },
                ].map((sc) => (
                  <div key={sc.s} className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
                    <code className="font-mono text-[13px] font-semibold text-[#ff8a3d]">{sc.s}</code>
                    <p className="mt-1 text-[13px] text-white/50">{sc.d}</p>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </div>
      </div>
    </main>
  )
}
