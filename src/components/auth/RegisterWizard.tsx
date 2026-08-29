"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  UserRound,
  IdCard,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  Briefcase,
  Globe,
  ArrowRight,
  ArrowLeft,
  Check,
  MapPin,
  Hash,
  ShieldCheck,
  Gift,
  PartyPopper,
  RotateCw,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { ButtonLoadingContent } from "@/components/ui/animated-loader";
import { setRememberMe } from "@/hooks/useIdleTimeout";
import { isStandalonePWA } from "@/lib/pwa";
import { signupFn, avaliarSenhaFn } from "@/lib/api/auth.functions";
import { salvarEnderecoFn } from "@/lib/api/cadastro.functions";
import { confirmEmailCodeFn, requestEmailCodeFn } from "@/lib/api/verification.functions";
import { startKycFn } from "@/lib/api/kyc.functions";
import { formatWhatsapp } from "@/lib/masks";
import { track, getGaClientId } from "@/lib/analytics/client";
import { PASSO_NOMES, motivoSlug } from "@/lib/analytics/events";

/* ------------------------------------------------------------------ */
/* Masks / helpers                                                     */
/* ------------------------------------------------------------------ */

function formatCpfCnpj(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return digits
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function formatCep(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})$/, "$1-$2");
}

const RAMOS = [
  "Varejo",
  "Serviços",
  "E-commerce",
  "Infoprodutos",
  "Apostas / iGaming",
  "Marketplace",
  "Outros",
] as const;

const USERNAME_RE = /^[A-Za-z0-9_]+$/;

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (!msg) return "Não foi possível concluir. Tente novamente.";
  const lower = msg.toLowerCase();
  if (lower.includes("rate")) return "Muitas tentativas. Aguarde um instante e tente de novo.";
  if (lower.includes("email") && (lower.includes("exist") || lower.includes("uso") || lower.includes("cadastr")))
    return "Este e-mail já está cadastrado.";
  if (lower.includes("cpf") || lower.includes("cnpj")) return "CPF/CNPJ inválido ou já cadastrado.";
  if (lower.includes("user") && (lower.includes("exist") || lower.includes("uso") || lower.includes("cadastr")))
    return "Este usuário já está em uso.";
  return msg;
}

/* ------------------------------------------------------------------ */
/* Field primitives (match AuthCard's visual language)                 */
/* ------------------------------------------------------------------ */

type FocusState = { focused: string | null; setFocused: (n: string | null) => void };

interface FieldProps extends FocusState {
  id: string;
  label: string;
  icon: React.ReactNode;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  trailing?: React.ReactNode;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  required?: boolean;
  disabled?: boolean;
  onBlur?: () => void;
  hint?: string;
}

function Field({
  id,
  label,
  icon,
  type = "text",
  placeholder,
  value,
  onChange,
  trailing,
  autoComplete,
  inputMode,
  required,
  disabled,
  onBlur,
  hint,
  focused,
  setFocused,
}: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.1em] text-white/40"
      >
        {label}
        {required && <span className="text-[#ff8a3d]">*</span>}
      </label>
      <div className="relative">
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30">{icon}</div>
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          disabled={disabled}
          aria-required={required}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(id)}
          onBlur={() => {
            setFocused(null);
            onBlur?.();
          }}
          className={cn(
            "h-11 w-full rounded-xl border bg-white/[0.03] pl-10 pr-10 text-[16px] text-white outline-none transition-colors duration-300 placeholder:text-white/25 disabled:opacity-60 sm:text-sm",
            focused === id
              ? "border-[#ff6a00]/50"
              : "border-white/[0.1] hover:border-[#ff6a00]/30",
          )}
        />
        {trailing && <div className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</div>}
      </div>
      {hint && <p className="text-[11px] text-white/40">{hint}</p>}
    </div>
  );
}

interface SelectFieldProps extends FocusState {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  required?: boolean;
  placeholder?: string;
}

function SelectField({
  id,
  label,
  icon,
  value,
  onChange,
  options,
  required,
  placeholder = "Selecione...",
  focused,
  setFocused,
}: SelectFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.1em] text-white/40"
      >
        {label}
        {required && <span className="text-[#ff8a3d]">*</span>}
      </label>
      <div className="relative">
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30">{icon}</div>
        <select
          id={id}
          name={id}
          value={value}
          aria-required={required}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(id)}
          onBlur={() => setFocused(null)}
          className={cn(
            "h-11 w-full appearance-none rounded-xl border bg-white/[0.03] pl-10 pr-8 text-sm outline-none transition-colors duration-300",
            value ? "text-white" : "text-white/40",
            focused === id
              ? "border-[#ff6a00]/50"
              : "border-white/[0.1] hover:border-[#ff6a00]/30",
          )}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((o) => (
            <option key={o} value={o} className="bg-[#111] text-white">
              {o}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stepper                                                             */
/* ------------------------------------------------------------------ */

const STEPS = [
  { n: 1, label: "Dados" },
  { n: 2, label: "Endereço" },
  { n: 3, label: "E-mail" },
  { n: 4, label: "Docs" },
  { n: 5, label: "Pronto" },
] as const;

function Stepper({ current }: { current: number }) {
  return (
    <div className="mb-7">
      <ol className="flex items-center">
        {STEPS.map((s, i) => {
          const done = current > s.n;
          const active = current === s.n;
          return (
            <React.Fragment key={s.n}>
              <li className="flex flex-col items-center gap-1.5">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition-all duration-300",
                    done && "border-transparent bg-gradient-brand text-white",
                    active && "border-[#ff6a00]/60 bg-[#ff6a00]/10 text-[#ff8a3d]",
                    !done && !active && "border-white/[0.1] bg-white/[0.03] text-white/40",
                  )}
                  aria-current={active ? "step" : undefined}
                >
                  {done ? <Check className="h-4 w-4" /> : s.n}
                </div>
                <span
                  className={cn(
                    "text-[10px] font-medium transition-colors sm:text-[11px]",
                    active ? "text-white" : "text-white/40",
                  )}
                >
                  {s.label}
                </span>
              </li>
              {i < STEPS.length - 1 && (
                <li className="mx-1 -mt-4 h-0.5 flex-1 overflow-hidden rounded-full bg-white/[0.08] sm:mx-2">
                  <motion.div
                    className="h-full bg-gradient-brand"
                    initial={false}
                    animate={{ width: current > s.n ? "100%" : "0%" }}
                    transition={{ duration: 0.4 }}
                  />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Animated step wrapper                                               */
/* ------------------------------------------------------------------ */

function StepShell({
  stepKey,
  title,
  subtitle,
  children,
}: {
  stepKey: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      key={stepKey}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
    >
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-medium tracking-tight text-white">{title}</h1>
        <p className="mt-1 text-sm text-white/45">{subtitle}</p>
      </div>
      {children}
    </motion.div>
  );
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="mb-3.5 rounded-xl border border-[#ff8a3d]/30 bg-[#ff8a3d]/10 px-3.5 py-2.5 text-sm text-[#ff8a3d]">
      {message}
    </div>
  );
}

const primaryBtn =
  "flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100";

/* ------------------------------------------------------------------ */
/* Main wizard                                                         */
/* ------------------------------------------------------------------ */

export default function RegisterWizard({ onLoginClick }: { onLoginClick: () => void }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [userId, setUserId] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  /* A conta nasce já no passo 1, então "abandono de cadastro" tem duas
     naturezas: perder o visitante antes do passo 1 (anônimo) e perder alguém
     que já existe em users nos passos 2–5 (recuperável). Os eventos abaixo
     separam os dois casos. */
  useEffect(() => {
    track({ name: "cadastro_iniciado", params: {} });
  }, []);

  /** Mostra o erro e mede o abandono no passo em que ele ocorreu. */
  function falhar(passo: number, mensagem: string) {
    setError(mensagem);
    track({ name: "cadastro_passo_erro", params: { passo, motivo: motivoSlug(mensagem) } });
  }

  /** Avança de passo medindo a conclusão do anterior. */
  function avancar(de: number) {
    track({ name: "cadastro_passo_concluido", params: { passo: de, passo_nome: PASSO_NOMES[de] } });
    setStep(de + 1);
  }

  /* Step 1 — Dados */
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [password, setPassword] = useState("");
  const [senhaAvaliacao, setSenhaAvaliacao] = useState<{ forca: "fraca" | "media" | "forte"; vazada: boolean } | null>(null);

  // Avalia a senha (força + já vazou em algum banco de dados conhecido, via
  // Pwned Passwords) com debounce — feedback ao vivo enquanto o usuário digita,
  // sem martelar a API a cada tecla.
  useEffect(() => {
    if (password.length < 8) {
      setSenhaAvaliacao(null);
      return;
    }
    const t = setTimeout(() => {
      avaliarSenhaFn({ data: { password } })
        .then(setSenhaAvaliacao)
        .catch(() => setSenhaAvaliacao(null));
    }, 500);
    return () => clearTimeout(t);
  }, [password]);

  const [ramo, setRamo] = useState("");
  const [site, setSite] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  /* Step 2 — Endereço */
  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);

  /* Step 3 — E-mail */
  const [code, setCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  /* shared */
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (cooldownRef.current) clearInterval(cooldownRef.current); }, []);

  function startCooldown(seconds: number) {
    setResendCooldown(seconds);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((s) => {
        if (s <= 1 && cooldownRef.current) {
          clearInterval(cooldownRef.current);
          cooldownRef.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  /* --------------------------- Step 1 submit --------------------------- */
  const cpfDigits = cpf.replace(/\D/g, "");
  const waDigits = whatsapp.replace(/\D/g, "");
  const step1Valid =
    fullName.trim().length > 0 &&
    USERNAME_RE.test(username) &&
    (cpfDigits.length === 11 || cpfDigits.length === 14) &&
    /\S+@\S+\.\S+/.test(email) &&
    waDigits.length >= 10 &&
    password.length >= 8 &&
    ramo.length > 0 &&
    acceptedTerms;

  async function submitStep1(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!USERNAME_RE.test(username)) {
      falhar(1, "Usuário deve conter apenas letras, números e _.");
      return;
    }
    if (!step1Valid) {
      falhar(1, "Preencha todos os campos obrigatórios corretamente.");
      return;
    }
    setLoading(true);
    try {
      const res = await signupFn({
        data: {
          email: email.trim(),
          cpf: cpfDigits,
          password,
          username: username.trim(),
          fullName: fullName.trim(),
          whatsapp: waDigits,
          ramoAtuacao: ramo,
          site: site.trim() || undefined,
          aceiteTermos: true,
          referralCode: referralCode.trim() || undefined,
          standalone: isStandalonePWA(),
          gaClientId: getGaClientId() ?? undefined,
        },
      });
      if (res.ok) {
        setUserId(res.userId);
        track({ name: "conta_criada", params: { user_id: res.userId } });
        setRememberMe(false);
        startCooldown(45);
        avancar(1);
      }
    } catch (err) {
      falhar(1, friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  /* --------------------------- Step 2: CEP lookup + submit --------------------------- */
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

  const step2Valid =
    cep.replace(/\D/g, "").length === 8 &&
    logradouro.trim() &&
    numero.trim() &&
    bairro.trim() &&
    cidade.trim() &&
    uf.trim().length === 2;

  async function submitStep2(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!step2Valid) {
      falhar(2, "Preencha o endereço completo.");
      return;
    }
    setLoading(true);
    try {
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
      avancar(2);
    } catch (err) {
      falhar(2, friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  /* --------------------------- Step 3: confirm / resend --------------------------- */
  async function submitStep3(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (code.length !== 6) {
      falhar(3, "Digite o código de 6 dígitos.");
      return;
    }
    setLoading(true);
    try {
      const res = await confirmEmailCodeFn({ data: { code } });
      const ok = (res as { ok?: boolean })?.ok ?? true;
      if (ok) {
        if (userId) track({ name: "email_verificado", params: { user_id: userId } });
        avancar(3);
      } else {
        falhar(3, "Código inválido ou expirado.");
      }
    } catch (err) {
      falhar(3, friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (resendCooldown > 0) return;
    setResendMsg(null);
    setError(null);
    try {
      await requestEmailCodeFn();
      setResendMsg("Código reenviado para o seu e-mail.");
      startCooldown(45);
    } catch (err) {
      setError(friendlyError(err));
    }
  }

  /* --------------------------- Step 4: KYC --------------------------- */
  async function startKyc() {
    setError(null);
    setLoading(true);
    try {
      if (userId) track({ name: "kyc_enviado", params: { user_id: userId } });
      const res = await startKycFn();
      const url = (res as { url?: string; alreadyApproved?: boolean })?.url;
      const alreadyApproved = (res as { alreadyApproved?: boolean })?.alreadyApproved;
      if (alreadyApproved || !url) {
        navigate({ to: "/onboarding/retorno" });
        return;
      }
      window.location.href = url;
    } catch (err) {
      falhar(4, friendlyError(err));
      setLoading(false);
    }
  }

  /* --------------------------- Render --------------------------- */
  return (
    <div>
      <Stepper current={step} />

      <ErrorBanner message={error} />

      <AnimatePresence mode="wait" initial={false}>
        {/* STEP 1 — DADOS */}
        {step === 1 && (
          <StepShell
            stepKey="s1"
            title="Crie sua conta"
            subtitle="Preencha seus dados para começar a usar a LaranjaPay"
          >
            <form onSubmit={submitStep1} className="space-y-3.5">
              <Field
                id="fullName"
                label="Nome completo / Razão Social"
                icon={<UserRound className="h-4 w-4" />}
                placeholder="Seu nome ou razão social"
                value={fullName}
                onChange={setFullName}
                autoComplete="name"
                required
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="username"
                label="Usuário"
                icon={<Hash className="h-4 w-4" />}
                placeholder="usuario_123"
                value={username}
                onChange={(v) => setUsername(v.replace(/[^A-Za-z0-9_]/g, ""))}
                autoComplete="username"
                required
                hint="Apenas letras, números e _"
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="cpf"
                label="CPF / CNPJ"
                icon={<IdCard className="h-4 w-4" />}
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(v) => setCpf(formatCpfCnpj(v))}
                inputMode="numeric"
                required
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="email"
                label="E-mail"
                icon={<Mail className="h-4 w-4" />}
                type="email"
                placeholder="voce@email.com"
                value={email}
                onChange={setEmail}
                autoComplete="email"
                required
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="whatsapp"
                label="WhatsApp"
                icon={<Phone className="h-4 w-4" />}
                placeholder="(11) 99999-9999"
                value={whatsapp}
                onChange={(v) => setWhatsapp(formatWhatsapp(v))}
                inputMode="tel"
                autoComplete="tel"
                required
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="password"
                label="Senha"
                icon={<Lock className="h-4 w-4" />}
                type={showPassword ? "text" : "password"}
                placeholder="Mínimo 8 caracteres"
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                required
                focused={focused}
                setFocused={setFocused}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-white/40 transition-colors hover:text-white"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />
              {senhaAvaliacao && (
                <p
                  className={cn(
                    "-mt-3 flex items-center gap-1.5 text-[11.5px]",
                    senhaAvaliacao.vazada
                      ? "text-red-400"
                      : senhaAvaliacao.forca === "fraca"
                        ? "text-[#ffb566]"
                        : senhaAvaliacao.forca === "media"
                          ? "text-white/50"
                          : "text-emerald-400",
                  )}
                >
                  {senhaAvaliacao.vazada
                    ? "⚠️ Essa senha já apareceu em vazamentos conhecidos — escolha outra."
                    : senhaAvaliacao.forca === "fraca"
                      ? "Senha fraca — misture letras, números e símbolos."
                      : senhaAvaliacao.forca === "media"
                        ? "Senha razoável."
                        : "Senha forte."}
                </p>
              )}
              <SelectField
                id="ramo"
                label="Ramo de Atuação"
                icon={<Briefcase className="h-4 w-4" />}
                value={ramo}
                onChange={setRamo}
                options={RAMOS}
                required
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="site"
                label="Site da Empresa"
                icon={<Globe className="h-4 w-4" />}
                type="url"
                placeholder="https://suaempresa.com (opcional)"
                value={site}
                onChange={setSite}
                inputMode="url"
                focused={focused}
                setFocused={setFocused}
              />
              <Field
                id="referralCode"
                label="Código de indicação"
                icon={<Gift className="h-4 w-4" />}
                placeholder="Opcional"
                value={referralCode}
                onChange={setReferralCode}
                focused={focused}
                setFocused={setFocused}
              />

              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-sm text-white/60">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-transparent accent-[#ff6a00]"
                />
                <span>
                  Li e aceito os{" "}
                  <Link to="/termos" className="font-medium text-[#ff8a3d] hover:underline">
                    Termos de Uso
                  </Link>{" "}
                  e a{" "}
                  <Link to="/privacidade" className="font-medium text-[#ff8a3d] hover:underline">
                    Política de PLD
                  </Link>
                  .
                </span>
              </label>

              <button type="submit" disabled={loading || !acceptedTerms} className={cn(primaryBtn, "mt-2")}>
                {loading ? (
                  <ButtonLoadingContent text="Criando conta" />
                ) : (
                  <>
                    Continuar
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-white/45">
              Já tem uma conta?{" "}
              <button type="button" onClick={onLoginClick} className="font-medium text-[#ff8a3d] hover:underline">
                Entrar
              </button>
            </p>
          </StepShell>
        )}

        {/* STEP 2 — ENDEREÇO */}
        {step === 2 && (
          <StepShell
            stepKey="s2"
            title="Seu endereço"
            subtitle="Usamos para validar sua conta e cumprir as normas de PLD"
          >
            <form onSubmit={submitStep2} className="space-y-3.5">
              <Field
                id="cep"
                label="CEP"
                icon={<MapPin className="h-4 w-4" />}
                placeholder="00000-000"
                value={cep}
                onChange={(v) => {
                  setCep(formatCep(v));
                  setCepError(null);
                }}
                onBlur={lookupCep}
                inputMode="numeric"
                required
                focused={focused}
                setFocused={setFocused}
                trailing={
                  cepLoading ? (
                    <RotateCw className="h-4 w-4 animate-spin text-white/40" />
                  ) : undefined
                }
                hint={cepError ?? "Preenchemos o endereço automaticamente"}
              />
              <Field
                id="logradouro"
                label="Logradouro"
                icon={<MapPin className="h-4 w-4" />}
                placeholder="Rua, avenida..."
                value={logradouro}
                onChange={setLogradouro}
                required
                focused={focused}
                setFocused={setFocused}
              />
              <div className="grid grid-cols-2 gap-3">
                <Field
                  id="numero"
                  label="Número"
                  icon={<Hash className="h-4 w-4" />}
                  placeholder="123"
                  value={numero}
                  onChange={setNumero}
                  inputMode="numeric"
                  required
                  focused={focused}
                  setFocused={setFocused}
                />
                <Field
                  id="complemento"
                  label="Complemento"
                  icon={<Hash className="h-4 w-4" />}
                  placeholder="Apto, sala..."
                  value={complemento}
                  onChange={setComplemento}
                  focused={focused}
                  setFocused={setFocused}
                />
              </div>
              <Field
                id="bairro"
                label="Bairro"
                icon={<MapPin className="h-4 w-4" />}
                placeholder="Bairro"
                value={bairro}
                onChange={setBairro}
                required
                focused={focused}
                setFocused={setFocused}
              />
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Field
                  id="cidade"
                  label="Cidade"
                  icon={<MapPin className="h-4 w-4" />}
                  placeholder="Cidade"
                  value={cidade}
                  onChange={setCidade}
                  required
                  focused={focused}
                  setFocused={setFocused}
                />
                <Field
                  id="uf"
                  label="UF"
                  icon={<MapPin className="h-4 w-4" />}
                  placeholder="UF"
                  value={uf}
                  onChange={(v) => setUf(v.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase())}
                  required
                  focused={focused}
                  setFocused={setFocused}
                />
              </div>

              <button type="submit" disabled={loading || !step2Valid} className={cn(primaryBtn, "mt-2")}>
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
          </StepShell>
        )}

        {/* STEP 3 — E-MAIL */}
        {step === 3 && (
          <StepShell
            stepKey="s3"
            title="Confirme seu e-mail"
            subtitle={`Enviamos um código de 6 dígitos para ${email || "seu e-mail"}`}
          >
            <form onSubmit={submitStep3} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="code" className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  Código de verificação
                </label>
                <input
                  id="code"
                  name="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  aria-required
                  className={cn(
                    "h-14 w-full rounded-xl border bg-white/[0.03] text-center text-2xl font-semibold tracking-[0.5em] text-white outline-none transition-colors duration-300 placeholder:text-white/25",
                    focused === "code"
                      ? "border-[#ff6a00]/50"
                      : "border-white/[0.1] hover:border-[#ff6a00]/30",
                  )}
                  onFocus={() => setFocused("code")}
                  onBlur={() => setFocused(null)}
                />
              </div>

              {resendMsg && <p className="text-center text-sm text-[#ff8a3d]">{resendMsg}</p>}

              <button type="submit" disabled={loading || code.length !== 6} className={primaryBtn}>
                {loading ? (
                  <ButtonLoadingContent text="Verificando" />
                ) : (
                  <>
                    Verificar
                    <Check className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={resendCode}
                disabled={resendCooldown > 0}
                className="w-full text-center text-sm text-white/50 transition-colors hover:text-white disabled:opacity-50"
              >
                {resendCooldown > 0 ? `Reenviar código em ${resendCooldown}s` : "Reenviar código"}
              </button>
            </form>
          </StepShell>
        )}

        {/* STEP 4 — DOCS / KYC */}
        {step === 4 && (
          <StepShell
            stepKey="s4"
            title="Verificação de identidade"
            subtitle="Última etapa para liberar todos os recursos"
          >
            <div className="space-y-5">
              <div className="flex justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-brand">
                  <ShieldCheck className="h-8 w-8 text-white" />
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.1] bg-white/[0.03] p-4 text-sm text-white/60">
                <p className="mb-2 font-medium text-white">Como funciona</p>
                <ul className="space-y-1.5">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8a3d]" />
                    Tenha um documento oficial em mãos (RG, CNH ou passaporte).
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8a3d]" />
                    Faremos uma selfie para confirmar que é você.
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8a3d]" />
                    Processo seguro com nosso parceiro Didit.
                  </li>
                </ul>
              </div>

              <button type="button" onClick={startKyc} disabled={loading} className={primaryBtn}>
                {loading ? (
                  <ButtonLoadingContent text="Iniciando" />
                ) : (
                  <>
                    Iniciar verificação
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate({ to: "/app" })}
                className="flex w-full items-center justify-center gap-1.5 text-sm text-white/50 transition-colors hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Pular por enquanto
              </button>
            </div>
          </StepShell>
        )}

        {/* STEP 5 — PRONTO */}
        {step === 5 && (
          <StepShell stepKey="s5" title="Cadastro concluído!" subtitle="Tudo certo. Bem-vindo à LaranjaPay.">
            <div className="space-y-6">
              <div className="flex justify-center">
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-brand"
                >
                  <PartyPopper className="h-10 w-10 text-white" />
                </motion.div>
              </div>
              <button type="button" onClick={() => navigate({ to: "/app" })} className={primaryBtn}>
                Ir para o app
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </StepShell>
        )}
      </AnimatePresence>
    </div>
  );
}
