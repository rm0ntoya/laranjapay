"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";
import { ButtonLoadingContent } from "@/components/ui/animated-loader";
import { setRememberMe } from "@/hooks/useIdleTimeout";
import { loginFn } from "@/lib/api/auth.functions";
import { requestPasswordResetFn, confirmPasswordResetFn } from "@/lib/api/verification.functions";
import RegisterWizard from "@/components/auth/RegisterWizard";

type Mode = "login" | "register";

const inputCls =
  "w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-3 text-[16px] text-white placeholder-white/25 outline-none transition-colors focus:border-[#ff6a00]/50 sm:text-[14.5px]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
        {label}
      </span>
      {children}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Left cinematic brand panel (pure CSS — no WebGL dependency)         */
/* ------------------------------------------------------------------ */

function BrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-[#050505] md:block">
      {/* base gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(15deg, #7a2f00 0%, #ff6a00 45%, #ffb566 75%, #ff8a3d 100%)",
        }}
      />
      {/* animated blinds overlay */}
      <motion.div
        aria-hidden
        className="absolute inset-0 mix-blend-overlay"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 2px, transparent 2px, transparent 54px)",
        }}
        animate={{ backgroundPositionX: ["0px", "54px"] }}
        transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
      />
      {/* drifting spotlight */}
      <motion.div
        aria-hidden
        className="absolute inset-0 mix-blend-lighten"
        animate={{
          background: [
            "radial-gradient(600px circle at 30% 30%, rgba(255,180,120,0.55), transparent 60%)",
            "radial-gradient(600px circle at 70% 60%, rgba(255,180,120,0.55), transparent 60%)",
            "radial-gradient(600px circle at 30% 30%, rgba(255,180,120,0.55), transparent 60%)",
          ],
        }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* grain / vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />

      <div className="pointer-events-none relative flex h-full flex-col justify-between p-12 lg:p-16">
        <Link to="/" className="pointer-events-auto flex w-fit items-center gap-2.5">
          <img src={laranjaPayLogo} alt="LaranjaPay" className="h-9 w-auto" />
        </Link>

        <div>
          <h2 className="max-w-md text-4xl font-medium leading-[1.1] tracking-tight text-white lg:text-5xl">
            Comece a receber hoje.
          </h2>
          <p className="mt-4 max-w-sm text-white/80">
            Conta aprovada em minutos. Sem mensalidade, sem burocracia — taxa só quando você vende.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              "PIX instantâneo, saque 24/7",
              "Antifraude embutido",
              "Taxas até 4x menores que o mercado",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2.5 text-[14.5px] text-white/90">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="shrink-0"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">
          +2.4M processados via PIX
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main auth screen                                                    */
/* ------------------------------------------------------------------ */

export default function AuthCard() {
  const [mode, setMode] = useState<Mode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMeState] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [fpStep, setFpStep] = useState<"email" | "reset">("email");
  const [fpEmail, setFpEmail] = useState("");
  const [fpCode, setFpCode] = useState("");
  const [fpNew, setFpNew] = useState("");
  const [fpMsg, setFpMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await loginFn({ data: { identifier: usuario, password: senha } });
      if (res.ok) {
        setRememberMe(rememberMe);
        navigate({ to: "/app" });
        return;
      }
      setError("E-mail/usuário ou senha incorretos.");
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
    <div className="lp-cinematic dark grid min-h-screen bg-[#050505] md:grid-cols-2">
      <BrandPanel />

      {/* Right — forms */}
      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          {/* mobile logo */}
          <Link to="/" className="mb-8 flex items-center gap-2.5 md:hidden">
            <img src={laranjaPayLogo} alt="LaranjaPay" className="h-8 w-auto" />
          </Link>

          {forgot ? (
            <div className="space-y-3.5">
              <h1 className="text-2xl font-medium tracking-tight text-white">Redefinir senha</h1>
              {error && <p className="text-sm text-[#ff8a3d]">{error}</p>}
              {fpStep === "email" ? (
                <>
                  <p className="text-sm text-white/50">
                    Informe seu email. Se houver conta, enviaremos um código de 6 dígitos.
                  </p>
                  <input
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    type="email"
                    placeholder="E-mail"
                    className={inputCls}
                  />
                  <button
                    onClick={async () => {
                      await requestPasswordResetFn({ data: { email: fpEmail } });
                      setFpStep("reset");
                      setFpMsg("Se o email existir, o código foi enviado.");
                    }}
                    className="w-full rounded-xl bg-gradient-brand py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white"
                  >
                    Enviar código
                  </button>
                </>
              ) : (
                <>
                  {fpMsg && <p className="text-sm text-white/50">{fpMsg}</p>}
                  <input
                    value={fpCode}
                    onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    placeholder="Código de 6 dígitos"
                    className={inputCls}
                  />
                  <input
                    value={fpNew}
                    onChange={(e) => setFpNew(e.target.value)}
                    type="password"
                    placeholder="Nova senha (mín. 8)"
                    className={inputCls}
                  />
                  <button
                    onClick={async () => {
                      const r = await confirmPasswordResetFn({
                        data: { email: fpEmail, code: fpCode, newPassword: fpNew },
                      });
                      if (r.ok) {
                        setForgot(false);
                        setMode("login");
                        setError("Senha redefinida! Faça login.");
                      } else {
                        setFpMsg("Código inválido ou expirado.");
                      }
                    }}
                    disabled={fpCode.length !== 6 || fpNew.length < 8}
                    className="w-full rounded-xl bg-gradient-brand py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white disabled:opacity-60"
                  >
                    Redefinir senha
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setForgot(false);
                  setFpStep("email");
                  setFpMsg("");
                  setError(null);
                }}
                className="w-full text-center text-sm text-white/50 transition-colors hover:text-white"
              >
                Voltar ao login
              </button>
            </div>
          ) : (
            <>
              {/* Tab switcher */}
              <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
                {(["login", "register"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      "flex-1 rounded-lg py-2.5 font-mono text-[12.5px] uppercase tracking-[0.08em] transition-colors",
                      mode === m ? "bg-white text-black" : "text-white/50 hover:text-white",
                    )}
                  >
                    {m === "login" ? "Entrar" : "Criar conta"}
                  </button>
                ))}
              </div>

              {isRegister ? (
                <div className="mt-8">
                  <RegisterWizard onLoginClick={() => setMode("login")} />
                </div>
              ) : (
                <>
                  <div className="mt-8">
                    <h1 className="text-2xl font-medium tracking-tight text-white">
                      Bem-vindo de volta
                    </h1>
                    <p className="mt-1.5 text-sm text-white/45">Entre pra ver seu painel.</p>
                  </div>

                  {error && (
                    <div className="mt-6 rounded-xl border border-[#ff8a3d]/30 bg-[#ff8a3d]/10 px-3.5 py-2.5 text-sm text-[#ff8a3d]">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <Field label="E-mail, usuário ou CPF">
                      <input
                        className={inputCls}
                        type="text"
                        autoComplete="username"
                        placeholder="voce@email.com"
                        value={usuario}
                        onChange={(e) => setUsuario(e.target.value)}
                      />
                    </Field>
                    <Field label="Senha">
                      <div className="relative">
                        <input
                          className={cn(inputCls, "pr-12")}
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder="••••••••"
                          value={senha}
                          onChange={(e) => setSenha(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] uppercase tracking-[0.08em] text-white/40 transition-colors hover:text-white"
                          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showPassword ? "Ocultar" : "Ver"}
                        </button>
                      </div>
                    </Field>
                    <div className="flex items-center justify-between">
                      <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white/50">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMeState(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-white/20 bg-transparent accent-[#ff6a00]"
                        />
                        Manter conectado
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgot(true);
                          setFpStep("email");
                          setFpMsg("");
                          setError(null);
                        }}
                        className="text-[13px] text-white/50 transition-colors hover:text-white"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white transition-transform hover:scale-[1.01] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100"
                    >
                      {isLoading ? (
                        <ButtonLoadingContent text="Entrando" />
                      ) : (
                        <>
                          Entrar
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-sm text-white/45">
                    Ainda não tem conta?{" "}
                    <button
                      type="button"
                      onClick={() => setMode("register")}
                      className="font-medium text-[#ff8a3d] hover:underline"
                    >
                      Criar conta
                    </button>
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
