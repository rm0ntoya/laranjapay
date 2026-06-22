"use client";

import React, { useState } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform } from "framer-motion";
import { User, Lock, IdCard, UserRound, Eye, EyeOff, ArrowRight, Mail, Gift } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";
import TermsAcceptDialog from "@/components/terms/TermsAcceptDialog";
import { ButtonLoadingContent } from "@/components/ui/animated-loader";
import { setRememberMe } from "@/hooks/useIdleTimeout";
import { loginFn, signupFn } from "@/lib/api/auth.functions";
import { requestPasswordResetFn, confirmPasswordResetFn } from "@/lib/api/verification.functions";

type Mode = "login" | "register";

function formatCPF(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

interface FieldProps {
  icon: React.ReactNode;
  type?: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  name: string;
  focused: string | null;
  setFocused: (n: string | null) => void;
  trailing?: React.ReactNode;
  autoComplete?: string;
}

function Field({
  icon,
  type = "text",
  placeholder,
  value,
  onChange,
  name,
  focused,
  setFocused,
  trailing,
  autoComplete,
}: FieldProps) {
  return (
    <div className="relative">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground/40">{icon}</div>
      <input
        type={type}
        name={name}
        autoComplete={autoComplete}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(name)}
        onBlur={() => setFocused(null)}
        className={cn(
          "h-11 w-full rounded-xl border bg-background/60 pl-10 pr-10 text-sm text-foreground outline-none transition-all duration-300 placeholder:text-foreground/40",
          focused === name
            ? "border-lp-orange-light shadow-glow-mint"
            : "border-border hover:border-lp-orange-light/50",
        )}
      />
      {trailing && <div className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</div>}
    </div>
  );
}

export default function AuthCard() {
  const [mode, setMode] = useState<Mode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const navigate = useNavigate();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMeState] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [fpStep, setFpStep] = useState<"email" | "reset">("email");
  const [fpEmail, setFpEmail] = useState("");
  const [fpCode, setFpCode] = useState("");
  const [fpNew, setFpNew] = useState("");
  const [fpMsg, setFpMsg] = useState("");

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useTransform(mouseY, [-300, 300], [8, -8]);
  const rotateY = useTransform(mouseX, [-300, 300], [-8, 8]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left - rect.width / 2);
    mouseY.set(e.clientY - rect.top - rect.height / 2);
  };
  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleCheckboxClick = () => {
    if (acceptedTerms) {
      setAcceptedTerms(false);
    } else {
      setTermsOpen(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "register" && !acceptedTerms) {
      setTermsOpen(true);
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      if (mode === "register") {
        const res = await signupFn({
          data: { email, cpf, password: senha, username: usuario, aceiteTermos: true, referralCode: referralCode || undefined },
        });
        if (res.ok) {
          setRememberMe(false);
          navigate({ to: "/onboarding" });
          return;
        }
      } else {
        const res = await loginFn({ data: { identifier: usuario, password: senha } });
        if (res.ok) {
          setRememberMe(rememberMe);
          navigate({ to: "/app" });
          return;
        }
        setError("E-mail/usuário ou senha incorretos.");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Não foi possível concluir. Tente novamente.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };


  const isRegister = mode === "register";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* Brand background glows */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "var(--gradient-hero)" }} />
      <div className="pointer-events-none absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-lp-orange-light/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-1/4 h-96 w-96 rounded-full bg-lp-orange/20 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformPerspective: 1200 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="rounded-3xl border border-border bg-card/80 p-8 shadow-elevated backdrop-blur-xl">
          {/* Logo */}
          <Link to="/" className="mb-6 flex items-center justify-center gap-2.5">
            <img src={laranjaPayLogo} alt="LaranjaPay" className="h-14 w-auto" />
          </Link>

          {forgot ? (
            <div className="space-y-3.5">
              <h1 className="text-2xl font-bold text-foreground">Redefinir senha</h1>
              {fpStep === "email" ? (
                <>
                  <p className="text-sm text-foreground/60">
                    Informe seu email. Se houver conta, enviaremos um código de 6 dígitos.
                  </p>
                  <input
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    type="email"
                    placeholder="E-mail"
                    className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
                  />
                  <button
                    onClick={async () => {
                      await requestPasswordResetFn({ data: { email: fpEmail } });
                      setFpStep("reset");
                      setFpMsg("Se o email existir, o código foi enviado.");
                    }}
                    className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
                  >
                    Enviar código
                  </button>
                </>
              ) : (
                <>
                  {fpMsg && <p className="text-sm text-foreground/60">{fpMsg}</p>}
                  <input
                    value={fpCode}
                    onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    placeholder="Código de 6 dígitos"
                    className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
                  />
                  <input
                    value={fpNew}
                    onChange={(e) => setFpNew(e.target.value)}
                    type="password"
                    placeholder="Nova senha (mín. 8)"
                    className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
                  />
                  <button
                    onClick={async () => {
                      const r = await confirmPasswordResetFn({ data: { email: fpEmail, code: fpCode, newPassword: fpNew } });
                      if (r.ok) {
                        setForgot(false);
                        setMode("login");
                        setError("Senha redefinida! Faça login.");
                      } else {
                        setFpMsg("Código inválido ou expirado.");
                      }
                    }}
                    disabled={fpCode.length !== 6 || fpNew.length < 8}
                    className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    Redefinir senha
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => { setForgot(false); setFpStep("email"); setFpMsg(""); }}
                className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
              >
                Voltar ao login
              </button>
            </div>
          ) : (
          <>
          {/* Mode toggle */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/50 p-1">
            {(["login", "register"] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "relative rounded-full py-2 text-sm font-semibold transition-colors",
                  mode === m ? "text-primary-foreground" : "text-foreground/60 hover:text-foreground",
                )}
              >
                {mode === m && (
                  <motion.span
                    layoutId="auth-pill"
                    className="absolute inset-0 rounded-full bg-gradient-brand shadow-soft"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{m === "login" ? "Entrar" : "Criar conta"}</span>
              </button>
            ))}
          </div>

          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold text-foreground">
              {isRegister ? "Crie sua conta" : "Bem-vindo de volta"}
            </h1>
            <p className="mt-1 text-sm text-foreground/60">
              {isRegister
                ? "Preencha seus dados para começar a usar a LaranjaPay"
                : "Entre para acessar sua conta LaranjaPay"}
            </p>
          </div>

          {error && (
            <div className="mb-3.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <AnimatePresence initial={false}>
              {isRegister && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-3.5 overflow-hidden"
                >
                  <Field
                    icon={<UserRound className="h-4 w-4" />}
                    name="nome"
                    placeholder="Nome completo"
                    value={nome}
                    onChange={setNome}
                    focused={focused}
                    setFocused={setFocused}
                    autoComplete="name"
                  />
                  <Field
                    icon={<IdCard className="h-4 w-4" />}
                    name="cpf"
                    placeholder="CPF (000.000.000-00)"
                    value={cpf}
                    onChange={(v) => setCpf(formatCPF(v))}
                    focused={focused}
                    setFocused={setFocused}
                  />
                  <Field
                    icon={<Mail className="h-4 w-4" />}
                    name="email"
                    type="email"
                    placeholder="E-mail"
                    value={email}
                    onChange={setEmail}
                    focused={focused}
                    setFocused={setFocused}
                    autoComplete="email"
                  />
                  <Field
                    icon={<Gift className="h-4 w-4" />}
                    name="referralCode"
                    placeholder="Código de indicação (opcional)"
                    value={referralCode}
                    onChange={setReferralCode}
                    focused={focused}
                    setFocused={setFocused}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <Field
              icon={<User className="h-4 w-4" />}
              name="usuario"
              placeholder={isRegister ? "Usuário" : "E-mail ou usuário"}
              value={usuario}
              onChange={setUsuario}
              focused={focused}
              setFocused={setFocused}
              autoComplete="username"
            />

            <Field
              icon={<Lock className="h-4 w-4" />}
              name="senha"
              type={showPassword ? "text" : "password"}
              placeholder="Senha"
              value={senha}
              onChange={setSenha}
              focused={focused}
              setFocused={setFocused}
              autoComplete={isRegister ? "new-password" : "current-password"}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-foreground/40 transition-colors hover:text-foreground"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            {!isRegister && (
              <div className="flex items-center justify-between text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-foreground/60">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMeState(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-lp-orange-light"
                  />
                  Lembrar de mim
                </label>
                <button
                  type="button"
                  onClick={() => { setForgot(true); setFpStep("email"); setFpMsg(""); }}
                  className="font-medium text-lp-orange hover:underline"
                >
                  Esqueceu a senha?
                </button>
              </div>
            )}

            {isRegister && (
              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-sm text-foreground/70">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={handleCheckboxClick}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-lp-orange-light"
                />
                <span>
                  Li e aceito os{" "}
                  <Link to="/termos" className="font-medium text-lp-orange hover:underline">
                    Termos e Condições Gerais de Uso
                  </Link>{" "}
                  e a{" "}
                  <Link to="/privacidade" className="font-medium text-lp-orange hover:underline">
                    Política de Privacidade
                  </Link>{" "}
                  da LaranjaPay.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={isLoading || (isRegister && !acceptedTerms)}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100"
            >
              {isLoading ? (
                <ButtonLoadingContent text={isRegister ? "Criando conta" : "Entrando"} />
              ) : (
                <>
                  {isRegister ? "Criar conta" : "Entrar"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>


          <p className="mt-6 text-center text-sm text-foreground/60">
            {isRegister ? "Já tem uma conta?" : "Ainda não tem conta?"}{" "}
            <button
              type="button"
              onClick={() => setMode(isRegister ? "login" : "register")}
              className="font-semibold text-lp-orange hover:underline"
            >
              {isRegister ? "Entrar" : "Criar conta"}
            </button>
          </p>
          </>
          )}
        </div>
      </motion.div>

      <TermsAcceptDialog
        open={termsOpen}
        onOpenChange={setTermsOpen}
        onAccept={() => {
          setAcceptedTerms(true);
          setTermsOpen(false);
        }}
      />
    </main>

  );
}
