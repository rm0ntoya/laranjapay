import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  Briefcase,
  Check,
  Eye,
  EyeOff,
  Globe,
  Hash,
  Lock,
  MapPin,
  Phone,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import { FormField, inputCls } from "@/components/dashboard-v2/primitives/FormField";
import { ButtonLoadingContent } from "@/components/ui/animated-loader";
import { cn } from "@/lib/utils";
import { formatWhatsapp } from "@/lib/masks";
import { completeSetupFn, validateSetupTokenFn } from "@/lib/api/partner.functions";
import { salvarEnderecoFn, salvarPerfilFn } from "@/lib/api/cadastro.functions";
import laranjaLogo from "@/assets/laranajapay-logo.png";
import laranjaIcon from "@/assets/laranajapay-icon.png";

export const Route = createFileRoute("/configurar-conta")({
  validateSearch: (s: Record<string, unknown>) => ({
    token: typeof s.token === "string" ? s.token : "",
  }),
  head: () => ({ meta: [{ title: "Configurar conta — LaranjaPay" }] }),
  component: ConfigurarConta,
});

const RAMOS = [
  "Varejo",
  "Serviços",
  "E-commerce",
  "Infoprodutos",
  "Apostas / iGaming",
  "Marketplace",
  "Outros",
] as const;

function formatCep(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})$/, "$1-$2");
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return msg || "Não foi possível concluir. Tente novamente.";
}

/* ------------------------------------------------------------------ */
/* Shell / Stepper                                                     */
/* ------------------------------------------------------------------ */

const STEP_LABELS = ["Senha", "Seus dados", "Verificação"] as const;

function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="mb-7 flex items-center" aria-label="Progresso do cadastro">
      {STEP_LABELS.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const done = current > n;
        const active = current === n;
        return (
          <li key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-200",
                  done && "border-transparent bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-white",
                  active && "border-[var(--lp2-orange)] bg-[var(--lp2-orange)]/10 text-[var(--lp2-orange)]",
                  !done && !active && "border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] text-[var(--lp2-text-faint)]",
                )}
                aria-current={active ? "step" : undefined}
              >
                {done ? <Check className="h-4 w-4" /> : n}
              </div>
              <span
                className={cn(
                  "text-[10px] font-medium sm:text-[11px]",
                  active ? "text-[var(--lp2-text)]" : "text-[var(--lp2-text-faint)]",
                )}
              >
                {label}
              </span>
            </div>
            {i < STEP_LABELS.length - 1 && (
              <div className="mx-2 -mt-4 h-0.5 flex-1 overflow-hidden rounded-full bg-[var(--lp2-border)]">
                <div
                  className="h-full bg-gradient-to-r from-[#FF6A00] to-[#FF8A1F] transition-[width] duration-300"
                  style={{ width: current > n ? "100%" : "0%" }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function TokenInvalido() {
  return (
    <div className="w-full max-w-[400px] text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lp2-danger-bg)]">
        <ShieldCheck className="h-6 w-6 text-[var(--lp2-danger)]" strokeWidth={1.5} />
      </div>
      <h2 className="font-sora text-2xl font-semibold text-[var(--lp2-text)]">Link inválido ou expirado</h2>
      <p className="mt-2 text-sm text-[var(--lp2-text-muted)]">
        Este link de configuração de conta não é mais válido. Solicite um novo link ou entre em contato com quem te
        convidou.
      </p>
      <a
        href="/auth"
        className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-sm font-semibold text-white shadow-soft transition-transform duration-150 active:scale-[0.96]"
      >
        Ir para o login
      </a>
    </div>
  );
}

function TokenCarregando() {
  return (
    <div className="flex w-full max-w-[400px] items-center justify-center py-16">
      <RotateCw className="h-5 w-5 animate-spin text-[var(--lp2-text-faint)]" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 1 — Senha                                                     */
/* ------------------------------------------------------------------ */

function EyeToggle({ shown, onClick }: { shown: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={shown ? "Ocultar senha" : "Mostrar senha"}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--lp2-text-faint)] transition-colors hover:text-[var(--lp2-text)]"
    >
      {shown ? <EyeOff className="h-4 w-4" strokeWidth={1.5} /> : <Eye className="h-4 w-4" strokeWidth={1.5} />}
    </button>
  );
}

function PassoSenha({
  token,
  email,
  onDone,
}: {
  token: string;
  email?: string;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const valid = password.length >= 8 && confirm.length >= 8;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setConfirmError(null);
    if (password.length < 8) {
      setConfirmError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setConfirmError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      await completeSetupFn({ data: { token, password } });
      onDone();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="font-sora text-2xl font-semibold text-[var(--lp2-text)]">Crie sua senha</h2>
      <p className="mt-1 text-sm text-[var(--lp2-text-muted)]">
        {email ? `Bem-vindo(a)! Defina uma senha para ${email}.` : "Defina uma senha para acessar sua conta."}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <FormField label="Senha" hint="Mínimo de 8 caracteres">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={cn(inputCls, "pl-10 pr-10")}
              required
            />
            <EyeToggle shown={showPassword} onClick={() => setShowPassword((v) => !v)} />
          </div>
        </FormField>

        <FormField label="Confirmar senha" error={confirmError ?? undefined}>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setConfirmError(null);
              }}
              className={cn(inputCls, "pl-10")}
              required
            />
          </div>
        </FormField>

        <button
          type="submit"
          disabled={loading || !valid}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-sm font-semibold text-white shadow-soft transition-transform duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100"
        >
          {loading ? (
            <ButtonLoadingContent text="Salvando" />
          ) : (
            <>
              Continuar
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 2 — Seus dados                                                */
/* ------------------------------------------------------------------ */

function PassoDados({ onDone }: { onDone: () => void }) {
  const [whatsapp, setWhatsapp] = useState("");
  const [ramo, setRamo] = useState("");
  const [site, setSite] = useState("");

  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);

  async function lookupCep() {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepError(null);
    setCepLoading(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = (await r.json()) as {
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
        erro?: boolean;
      };
      if (data.erro) {
        setCepError("CEP não encontrado.");
        return;
      }
      if (data.logradouro) setLogradouro(data.logradouro);
      if (data.bairro) setBairro(data.bairro);
      if (data.localidade) setCidade(data.localidade);
      if (data.uf) setUf(data.uf);
    } catch {
      setCepError("Não foi possível consultar o CEP.");
    } finally {
      setCepLoading(false);
    }
  }

  const waDigits = whatsapp.replace(/\D/g, "");
  const step2Valid =
    waDigits.length >= 10 &&
    ramo.length > 0 &&
    cep.replace(/\D/g, "").length === 8 &&
    logradouro.trim().length > 0 &&
    numero.trim().length > 0 &&
    bairro.trim().length > 0 &&
    cidade.trim().length > 0 &&
    uf.trim().length === 2;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!step2Valid) {
      toast.error("Preencha todos os campos obrigatórios corretamente.");
      return;
    }
    setLoading(true);
    try {
      await salvarPerfilFn({
        data: {
          whatsapp: waDigits,
          ramoAtuacao: ramo,
          site: site.trim() || undefined,
        },
      });
      await salvarEnderecoFn({
        data: {
          cep: cep.replace(/\D/g, ""),
          logradouro: logradouro.trim(),
          numero: numero.trim(),
          complemento: complemento.trim() || undefined,
          bairro: bairro.trim(),
          cidade: cidade.trim(),
          uf: uf.trim().toUpperCase(),
        },
      });
      onDone();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="font-sora text-2xl font-semibold text-[var(--lp2-text)]">Seus dados</h2>
      <p className="mt-1 text-sm text-[var(--lp2-text-muted)]">
        Usamos para validar sua conta e cumprir as normas de PLD.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <FormField label="WhatsApp">
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <input
              id="whatsapp"
              name="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(11) 99999-9999"
              value={whatsapp}
              onChange={(e) => setWhatsapp(formatWhatsapp(e.target.value))}
              className={cn(inputCls, "pl-10")}
              required
            />
          </div>
        </FormField>

        <FormField label="Ramo de atuação">
          <div className="relative">
            <Briefcase className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <select
              id="ramo"
              name="ramo"
              value={ramo}
              onChange={(e) => setRamo(e.target.value)}
              className={cn(inputCls, "appearance-none pl-10", ramo ? "" : "text-[var(--lp2-text-faint)]")}
              required
            >
              <option value="" disabled>
                Selecione...
              </option>
              {RAMOS.map((r) => (
                <option key={r} value={r} className="bg-[var(--lp2-bg-elevated)] text-[var(--lp2-text)]">
                  {r}
                </option>
              ))}
            </select>
          </div>
        </FormField>

        <FormField label="Site (opcional)">
          <div className="relative">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <input
              id="site"
              name="site"
              type="url"
              inputMode="url"
              placeholder="https://suaempresa.com"
              value={site}
              onChange={(e) => setSite(e.target.value)}
              className={cn(inputCls, "pl-10")}
            />
          </div>
        </FormField>

        <FormField label="CEP" error={cepError ?? undefined} hint={cepError ? undefined : "Preenchemos o endereço automaticamente"}>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lp2-text-faint)]" strokeWidth={1.5} />
            <input
              id="cep"
              name="cep"
              inputMode="numeric"
              placeholder="00000-000"
              value={cep}
              onChange={(e) => {
                setCep(formatCep(e.target.value));
                setCepError(null);
              }}
              onBlur={lookupCep}
              className={cn(inputCls, "pl-10 pr-10")}
              required
            />
            {cepLoading && (
              <RotateCw className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--lp2-text-faint)]" />
            )}
          </div>
        </FormField>

        <FormField label="Logradouro">
          <input
            id="logradouro"
            name="logradouro"
            placeholder="Rua, avenida..."
            value={logradouro}
            onChange={(e) => setLogradouro(e.target.value)}
            className={inputCls}
            required
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Número">
            <input
              id="numero"
              name="numero"
              inputMode="numeric"
              placeholder="123"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              className={inputCls}
              required
            />
          </FormField>
          <FormField label="Complemento">
            <input
              id="complemento"
              name="complemento"
              placeholder="Apto, sala..."
              value={complemento}
              onChange={(e) => setComplemento(e.target.value)}
              className={inputCls}
            />
          </FormField>
        </div>

        <FormField label="Bairro">
          <input
            id="bairro"
            name="bairro"
            placeholder="Bairro"
            value={bairro}
            onChange={(e) => setBairro(e.target.value)}
            className={inputCls}
            required
          />
        </FormField>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <FormField label="Cidade">
            <input
              id="cidade"
              name="cidade"
              placeholder="Cidade"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              className={inputCls}
              required
            />
          </FormField>
          <FormField label="UF">
            <input
              id="uf"
              name="uf"
              placeholder="UF"
              value={uf}
              onChange={(e) => setUf(e.target.value.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase())}
              className={cn(inputCls, "w-16 text-center")}
              required
            />
          </FormField>
        </div>

        <button
          type="submit"
          disabled={loading || !step2Valid}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-sm font-semibold text-white shadow-soft transition-transform duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100"
        >
          {loading ? (
            <ButtonLoadingContent text="Salvando" />
          ) : (
            <>
              Continuar
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 3 — Verificação                                               */
/* ------------------------------------------------------------------ */

function PassoVerificacao() {
  const navigate = useNavigate();

  return (
    <div>
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] shadow-soft">
        <ShieldCheck className="h-7 w-7 text-white" strokeWidth={1.5} />
      </div>

      <h2 className="font-sora mt-4 text-center text-2xl font-semibold text-[var(--lp2-text)]">Conta criada!</h2>
      <p className="mt-2 text-center text-sm text-[var(--lp2-text-muted)]">
        Falta só a verificação de identidade. Sem ela, você pode receber PIX normalmente, mas não pode sacar.
      </p>

      <div className="mt-7 space-y-3">
        <button
          type="button"
          onClick={() => navigate({ to: "/app" })}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-sm font-semibold text-white shadow-soft transition-transform duration-150 active:scale-[0.96]"
        >
          Verificar identidade agora
          <ArrowRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => navigate({ to: "/app" })}
          className="w-full text-center text-sm text-[var(--lp2-text-muted)] transition-colors hover:text-[var(--lp2-text)]"
        >
          Fazer depois
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

function ConfigurarConta() {
  const { token } = Route.useSearch();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const info = useQuery({
    queryKey: ["setup-token", token],
    queryFn: () => validateSetupTokenFn({ data: { token } }),
    enabled: token.length >= 32,
    retry: false,
  });

  const tokenInvalid = token.length < 32 || info.isError;

  return (
    <main className="min-h-screen bg-[var(--lp2-app-bg)] sm:grid sm:grid-cols-2">
      {/* Painel brand — sempre dark, independente do tema global do app */}
      <div className="dark relative flex h-[120px] shrink-0 flex-col justify-center overflow-hidden bg-[var(--lp2-bg)] px-6 sm:h-auto sm:min-h-screen sm:px-12 sm:py-12">
        <div
          className="lp2-grid-bg lp2-noise pointer-events-none absolute inset-0"
          style={{ background: "var(--lp2-gradient-hero)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 right-0 h-[500px] w-[500px]"
          style={{ background: "var(--lp2-glow)" }}
        />
        <img
          src={laranjaIcon}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -right-24 w-[400px] opacity-[0.04]"
        />

        <div className="relative z-10 flex h-full flex-col sm:justify-between">
          <a href="/" className="flex items-center gap-2">
            <img src={laranjaLogo} alt="LaranjaPay" className="h-8 w-auto sm:h-10" />
          </a>

          <div className="hidden sm:block">
            <h1
              className="font-sora max-w-md text-[2.5rem] font-bold leading-[1.05] tracking-[-0.02em] text-white"
              style={{ textWrap: "balance" }}
            >
              Sua conta já está criada. Falta pouco.
            </h1>
            <p className="mt-4 max-w-sm text-sm text-white/70">
              Em poucos passos você define sua senha, completa seus dados e já pode começar a receber PIX.
            </p>
          </div>

          <p className="mt-2 text-sm text-white/70 sm:hidden">Sua conta já está criada. Falta pouco.</p>
        </div>
      </div>

      {/* Painel de formulário — tema normal do app */}
      <div className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-[400px]">
          {tokenInvalid ? (
            <TokenInvalido />
          ) : info.isLoading ? (
            <TokenCarregando />
          ) : (
            <>
              <Stepper current={step} />
              {step === 1 && (
                <PassoSenha token={token} email={info.data?.email} onDone={() => setStep(2)} />
              )}
              {step === 2 && <PassoDados onDone={() => setStep(3)} />}
              {step === 3 && <PassoVerificacao />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
