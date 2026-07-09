import { createFileRoute, redirect } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, ExternalLink, KeyRound, ShieldCheck } from "lucide-react";
import { getPartnerStatusFn } from "@/lib/api/partner.functions";

export const Route = createFileRoute("/app/docs-parceiro")({
  beforeLoad: async () => {
    const { enabled } = await getPartnerStatusFn();
    if (!enabled) throw redirect({ to: "/app" });
  },
  head: () => ({
    meta: [{ title: "Documentação Parceiro — LaranjaPay" }],
  }),
  component: DocsParceiroPage,
});

/* ─── CodeBlock (vocabulário reduzido de docs.tsx, sem reexportar nada de lá) ── */
function CodeBlock({ filename, children }: { filename: string; children: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/5 shadow-2xl font-mono text-sm">
      <div className="flex items-center gap-2 bg-[#1e1e1e] px-4 py-2.5 border-b border-white/8">
        <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
        <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
        <span className="h-3 w-3 rounded-full bg-[#28C840]" />
        <span className="mx-auto text-xs tracking-wide text-white/30">{filename}</span>
      </div>
      <pre className="overflow-x-auto whitespace-pre bg-[#0d0d0d] p-5 leading-relaxed text-[#e5e7eb]">
        {children}
      </pre>
    </div>
  );
}

/* ─── MethodBadge ─────────────────────────────────────────────────────── */
function MethodBadge({ method }: { method: "POST" }) {
  return (
    <span className="inline-flex items-center rounded-md border border-blue-500/20 bg-blue-500/15 px-2 py-0.5 font-mono text-xs font-bold text-blue-400">
      {method}
    </span>
  );
}

/* ─── ParamRow ────────────────────────────────────────────────────────── */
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
        <code className="font-mono text-xs text-[#E25A12]">{name}</code>
      </td>
      <td className="py-3 pr-4 align-top">
        <code className="text-xs text-foreground/50">{type}</code>
      </td>
      <td className="py-3 pr-4 align-top">
        {required ? (
          <span className="text-xs font-medium text-destructive">obrigatório</span>
        ) : (
          <span className="text-xs text-foreground/40">opcional</span>
        )}
      </td>
      <td className="py-3 align-top text-sm text-foreground/70">{desc}</td>
    </tr>
  );
}

/* ─── SectionTitle ────────────────────────────────────────────────────── */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 pt-2 text-xl font-bold text-foreground">{children}</h2>;
}

/* ─── ErrorRow ────────────────────────────────────────────────────────── */
function ErrorRow({ status, code, desc }: { status: string; code: string; desc: string }) {
  return (
    <tr className="border-b border-border/40 last:border-0">
      <td className="px-4 py-3">
        <span
          className={`font-mono text-xs font-bold ${
            status.startsWith("4") ? "text-amber-400" : "text-red-400"
          }`}
        >
          {status}
        </span>
      </td>
      <td className="px-4 py-3">
        <code className="text-xs text-[#E25A12]">{code}</code>
      </td>
      <td className="px-4 py-3 text-sm text-foreground/70">{desc}</td>
    </tr>
  );
}

const ERRORS: Array<{ status: string; code: string; desc: string }> = [
  { status: "401", code: "UNAUTHORIZED", desc: "Token inválido ou expirado." },
  { status: "403", code: "FORBIDDEN", desc: "Token de app mobile — não permitido nesse endpoint." },
  {
    status: "400 ou 422",
    code: "MISSING_REQUIRED_FIELD",
    desc: "400 se o body não for um JSON válido; 422 se o JSON é válido mas falta email, cpf ou full_name.",
  },
  {
    status: "422",
    code: "PARTNER_NOT_ENABLED",
    desc: "A conta que fez a chamada não está habilitada como parceiro.",
  },
  { status: "422", code: "INVALID_CPF", desc: "CPF/CNPJ inválido (falha no dígito verificador)." },
  { status: "422", code: "INVALID_EMAIL", desc: "Email em formato inválido." },
  { status: "422", code: "INVALID_NAME", desc: "Nome completo inválido." },
  {
    status: "409",
    code: "DUPLICATE_ACCOUNT",
    desc: "Já existe uma conta com esse email ou CPF/CNPJ.",
  },
  {
    status: "429",
    code: "RATE_LIMITED",
    desc: "Limite de 30 criações de conta por hora, por conta parceira, excedido.",
  },
];

const CURL_EXAMPLE = `curl -X POST https://api.laranja.site/api/v2/partner/accounts \\
  -H "Authorization: Bearer {access_token}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "email": "cliente@exemplo.com",
    "cpf": "12345678900",
    "full_name": "Cliente Exemplo",
    "username": "clienteexemplo",
    "whatsapp": "5511999999999"
  }'`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "account": { "id": "uuid-aqui", "email": "cliente@exemplo.com", "username": "clienteexemplo" },
  "api_credentials": {
    "client_id": "...",
    "client_secret": "...",
    "signing_key": "..."
  },
  "cashout_enabled": false,
  "request_id": "req_...",
  "timestamp": "2026-07-09T14:30:00.000Z"
}`;

function DocsParceiroPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-10 pb-16">
      {/* ── Cabeçalho ─────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Documentação do Parceiro</h1>
        <p className="mt-2 leading-relaxed text-foreground/70">
          Como parceiro, você pode criar contas LaranjaPay programaticamente e cobrar em nome dos
          seus clientes.
        </p>
      </div>

      {/* ── Autenticação ──────────────────────────────────────────── */}
      <section>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-foreground/40" />
            Autenticação
          </span>
        </SectionTitle>
        <p className="leading-relaxed text-foreground/70">
          Use o mesmo Bearer token de qualquer app de API que você já tenha criado normalmente em{" "}
          <code className="text-xs text-[#E25A12]">/app/api</code> — não existe scope especial para
          este endpoint. O único gate é a sua conta estar habilitada como parceiro pelo nosso time;
          não há autoatendimento para essa habilitação.
        </p>
      </section>

      {/* ── Endpoint ──────────────────────────────────────────────── */}
      <section>
        <div className="mb-4">
          <p className="mb-2 text-base font-semibold text-foreground">Criar conta de cliente</p>
          <div className="flex items-center gap-2">
            <MethodBadge method="POST" />
            <code className="font-mono text-sm text-foreground/70">/api/v2/partner/accounts</code>
          </div>
        </div>

        <div className="mb-6 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Campo
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Tipo
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Obrigatório
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Descrição
                </th>
              </tr>
            </thead>
            <tbody>
              <ParamRow
                name="email"
                type="string"
                required
                desc="Email do titular da nova conta."
              />
              <ParamRow
                name="cpf"
                type="string"
                required
                desc="CPF (11 dígitos) ou CNPJ (14 dígitos) do titular, validado por dígito verificador."
              />
              <ParamRow name="full_name" type="string" required desc="Nome completo do titular." />
              <ParamRow
                name="username"
                type="string"
                required={false}
                desc="Se omitido, é gerado automaticamente a partir do email."
              />
              <ParamRow
                name="whatsapp"
                type="string"
                required={false}
                desc="Número de WhatsApp do titular."
              />
            </tbody>
          </table>
        </div>

        <p className="mb-3 text-sm font-medium text-foreground/60">Exemplo de requisição</p>
        <div className="mb-6">
          <CodeBlock filename="request.sh">{CURL_EXAMPLE}</CodeBlock>
        </div>

        <p className="mb-3 text-sm font-medium text-foreground/60">Resposta (200)</p>
        <CodeBlock filename="response.json">{RESPONSE_EXAMPLE}</CodeBlock>
      </section>

      {/* ── Aviso destacado ───────────────────────────────────────── */}
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-4">
        <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-400">
          <AlertTriangle className="h-4 w-4" />
          Guarde as credenciais agora
        </p>
        <p className="text-sm leading-relaxed text-foreground/70">
          Guarde <code className="text-xs text-[#E25A12]">client_secret</code> e{" "}
          <code className="text-xs text-[#E25A12]">signing_key</code> da resposta — eles não podem
          ser recuperados depois. A conta criada já recebe PIX imediatamente; saques ficam
          bloqueados até o titular definir senha, completar o cadastro e verificar a identidade
          (link enviado automaticamente por email).
        </p>
      </div>

      {/* ── Fluxo do titular ──────────────────────────────────────── */}
      <section>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-foreground/40" />
            Fluxo do titular
          </span>
        </SectionTitle>
        <p className="mb-4 leading-relaxed text-foreground/70">
          Depois que a conta é criada, o titular percorre este caminho até poder sacar:
        </p>
        <ol className="space-y-2">
          {[
            "Recebe um email com o link de configuração da conta",
            "Define a senha da conta",
            "Completa o cadastro (dados pessoais)",
            "Verifica a identidade (KYC)",
            "Saque liberado",
          ].map((step, i) => (
            <li
              key={step}
              className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-4 py-3"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground/60">
                {i + 1}
              </span>
              <span className="text-sm text-foreground/80">{step}</span>
              {i < 4 && <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-foreground/20" />}
            </li>
          ))}
        </ol>
      </section>

      {/* ── Webhooks ──────────────────────────────────────────────── */}
      <section>
        <SectionTitle>Webhooks</SectionTitle>
        <p className="leading-relaxed text-foreground/70">
          O <code className="text-xs text-[#E25A12]">webhook_url</code> enviado por requisição e o
          webhook já configurado no seu app funcionam normalmente para os cashins recebidos pela
          conta recém-criada. Para detalhes completos (formato do payload, assinatura, retries),
          veja a{" "}
          <a
            href="/docs#webhooks"
            className="inline-flex items-center gap-1 font-medium text-[#E25A12] hover:underline"
          >
            documentação pública <ExternalLink className="h-3 w-3" />
          </a>
          , seção Webhooks.
        </p>
      </section>

      {/* ── Erros ─────────────────────────────────────────────────── */}
      <section>
        <SectionTitle>Erros</SectionTitle>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  HTTP
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Code
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Descrição
                </th>
              </tr>
            </thead>
            <tbody>
              {ERRORS.map((e) => (
                <ErrorRow key={e.code} status={e.status} code={e.code} desc={e.desc} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
