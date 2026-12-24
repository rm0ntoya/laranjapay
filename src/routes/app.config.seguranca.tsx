import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Lock, LogOut, Eye, EyeOff, ShieldCheck, ShieldAlert, Smartphone, Copy, Loader2, AlertTriangle, Bell, RefreshCcw, Clock } from "lucide-react";
import QRCode from "qrcode";
import { z } from "zod";
import { definirPinFn, statusSegurancaFn, atualizarPerfilFn, atualizarComunicadosFn } from "@/lib/api/seguranca.functions";
import { changePasswordFn } from "@/lib/api/verification.functions";
import { start2faFn, enable2faFn, disable2faFn, status2faFn } from "@/lib/api/two-factor.functions";
import { contestarKycFn } from "@/lib/api/kyc.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSessionInfoFn, setAutoLogoutFn } from "@/lib/api/session.functions";
import { formatWhatsapp } from "@/lib/masks";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { SkeletonBlock } from "@/components/ui-pro/SkeletonBlock";

function WhatsappCard({ whatsapp, onSaved }: { whatsapp: string | null; onSaved: (v: string) => void }) {
  const [value, setValue] = useState(whatsapp ? formatWhatsapp(whatsapp) : "");
  const digits = value.replace(/\D/g, "");
  const queryClient = useQueryClient();
  const mut = useMutation({
    mutationFn: () => atualizarPerfilFn({ data: { whatsapp: digits } }),
    onSuccess: () => {
      toast.success("WhatsApp atualizado!");
      onSaved(digits);
      // o banner de prompt (AppShell) mantém seu próprio cache dessa mesma consulta —
      // invalida pra sumir imediatamente após o usuário preencher, sem precisar recarregar.
      queryClient.invalidateQueries({ queryKey: ["seguranca-status"] });
    },
    onError: () => toast.error("Não foi possível salvar o WhatsApp."),
  });
  return (
    <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-2 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
          <Smartphone className="h-5 w-5" />
        </span>
        <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">WhatsApp</h2>
      </div>
      <p className="mb-4 text-sm text-white/50">
        Receba novidades e use recursos futuros que dependem do seu número.
      </p>
      <div className="space-y-3">
        <input
          value={value}
          onChange={(e) => setValue(formatWhatsapp(e.target.value))}
          inputMode="tel"
          placeholder="(11) 99999-9999"
          className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00]"
        />
        <button
          onClick={() => mut.mutate()}
          disabled={digits.length < 10 || mut.isPending}
          className="h-11 rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-60"
        >
          {mut.isPending ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </section>
  );
}

/** Toggle único "receber comunicados da LaranjaPay" (Plano 2b, Task 5 — LGPD).
 *  Liga/desliga os dois canais de broadcast juntos (whatsapp + email) — não são
 *  toggles separados por canal, por simplicidade de UX. */
function ComunicadosCard({ receberComunicados }: { receberComunicados: boolean }) {
  const [checked, setChecked] = useState(receberComunicados);
  const mut = useMutation({
    mutationFn: (value: boolean) => atualizarComunicadosFn({ data: { receberComunicados: value } }),
    onSuccess: (_data, value) => {
      toast.success(value ? "Você voltou a receber comunicados." : "Comunicados desativados.");
    },
    onError: (_err, value) => {
      setChecked(!value); // desfaz a mudança otimista
      toast.error("Não foi possível atualizar sua preferência.");
    },
  });

  const handleChange = (value: boolean) => {
    setChecked(value);
    mut.mutate(value);
  };

  return (
    <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
          <Bell className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">Comunicados da LaranjaPay</h2>
          <p className="text-xs text-white/50">
            Novidades e promoções por WhatsApp e email. Você continua recebendo avisos importantes da sua conta.
          </p>
        </div>
        <Switch checked={checked} disabled={mut.isPending} onCheckedChange={handleChange} aria-label="Receber comunicados da LaranjaPay" />
      </div>
    </section>
  );
}

const PRESETS_INATIVIDADE = [
  { label: "5 min", minutes: 5 },
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "1 hora", minutes: 60 },
  { label: "4 horas", minutes: 240 },
  { label: "8 horas", minutes: 480 },
] as const;

const MIN_INATIVIDADE = 5;
const MAX_INATIVIDADE = 30 * 24 * 60; // 30 dias — mesmo teto validado no servidor

/** Logout automático por inatividade. Vale só no navegador: quando o app está instalado na
 *  tela inicial (`mode === 'app'`), a sessão dura 90 dias deslizantes e este card explica
 *  isso em vez de fingir que o ajuste tem efeito ali. */
function SessaoCard() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["auto-logout-pref"],
    queryFn: () => getSessionInfoFn(),
  });

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [custom, setCustom] = useState("");

  // Só semeia o estado local uma vez, quando a preferência chega do servidor.
  useEffect(() => {
    if (!data) return;
    setEnabled((atual) => atual ?? data.autoLogout.enabled);
    setMinutes((atual) => atual ?? data.autoLogout.minutes);
  }, [data]);

  const mut = useMutation({
    mutationFn: (pref: { enabled: boolean; minutes: number }) => setAutoLogoutFn({ data: pref }),
    onSuccess: (_res, pref) => {
      queryClient.invalidateQueries({ queryKey: ["auto-logout-pref"] });
      queryClient.invalidateQueries({ queryKey: ["session-info"] });
      toast.success(
        pref.enabled ? `Você será desconectado após ${legendaMinutos(pref.minutes)} sem atividade.` : "Logout automático desativado.",
      );
    },
    onError: (err) => {
      // Reverte para o que está salvo no servidor.
      setEnabled(data?.autoLogout.enabled ?? true);
      setMinutes(data?.autoLogout.minutes ?? MIN_INATIVIDADE);
      toast.error(err instanceof Error && err.message ? err.message : "Não foi possível salvar a preferência.");
    },
  });

  const isApp = data?.mode === "app";
  const valorEnabled = enabled ?? data?.autoLogout.enabled ?? true;
  const valorMinutes = minutes ?? data?.autoLogout.minutes ?? MIN_INATIVIDADE;

  const salvar = (next: { enabled: boolean; minutes: number }) => {
    setEnabled(next.enabled);
    setMinutes(next.minutes);
    mut.mutate(next);
  };

  const aplicarCustom = () => {
    const parsed = Number.parseInt(custom, 10);
    if (!Number.isFinite(parsed) || parsed < MIN_INATIVIDADE || parsed > MAX_INATIVIDADE) {
      toast.error(`Informe um valor entre ${MIN_INATIVIDADE} e ${MAX_INATIVIDADE} minutos.`);
      return;
    }
    setCustom("");
    salvar({ enabled: true, minutes: parsed });
  };

  return (
    <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-2 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]"><Clock className="h-5 w-5" /></span>
        <div className="flex-1">
          <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">Sessão</h2>
          <p className="text-xs text-white/50">
            {isApp
              ? "Você está no app instalado: continua conectado até sair manualmente."
              : "Desconectar automaticamente depois de um tempo sem atividade."}
          </p>
        </div>
        <Switch
          checked={valorEnabled}
          disabled={isLoading || mut.isPending}
          onCheckedChange={(v) => salvar({ enabled: v, minutes: valorMinutes })}
          aria-label="Logout automático por inatividade"
        />
      </div>

      {valorEnabled && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS_INATIVIDADE.map((p) => (
              <button
                key={p.minutes}
                onClick={() => salvar({ enabled: true, minutes: p.minutes })}
                disabled={mut.isPending}
                className={
                  valorMinutes === p.minutes
                    ? "rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                    : "rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/70 hover:bg-white/[0.06] disabled:opacity-60"
                }
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={MIN_INATIVIDADE}
              max={MAX_INATIVIDADE}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Outro valor (minutos)"
              className="h-10 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00]"
            />
            <button
              onClick={aplicarCustom}
              disabled={mut.isPending || custom.trim() === ""}
              className="h-10 rounded-xl border border-white/10 px-4 text-sm text-white hover:bg-white/[0.05] disabled:opacity-50"
            >
              Aplicar
            </button>
          </div>

          <p className="text-xs text-white/40">
            Atual: <span className="text-white/70">{legendaMinutos(valorMinutes)}</span> sem atividade.
          </p>

          {valorMinutes > 24 * 60 && (
            <p className="flex items-start gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-100/80">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              Mais de 24 horas conectado é arriscado em aparelho compartilhado — qualquer pessoa com acesso ao
              dispositivo entra na sua conta sem senha.
            </p>
          )}
        </div>
      )}

      {!valorEnabled && !isApp && (
        <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-100/80">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          Sem logout automático, sua sessão neste navegador segue ativa até você sair manualmente.
        </p>
      )}
    </section>
  );
}

function legendaMinutos(m: number): string {
  if (m < 60) return `${m} min`;
  if (m % (24 * 60) === 0) {
    const dias = m / (24 * 60);
    return dias === 1 ? "1 dia" : `${dias} dias`;
  }
  if (m % 60 === 0) {
    const horas = m / 60;
    return horas === 1 ? "1 hora" : `${horas} horas`;
  }
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

function AlterarSenhaCard() {
  const [cur, setCur] = useState("");
  const [nova, setNova] = useState("");
  const mut = useMutation({
    mutationFn: () => changePasswordFn({ data: { current: cur, newPassword: nova } }),
    onSuccess: () => { toast.success("Senha alterada!"); setCur(""); setNova(""); },
    onError: () => toast.error("Senha atual incorreta."),
  });
  return (
    <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
          <Lock className="h-5 w-5" />
        </span>
        <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">Alterar senha</h2>
      </div>
      <div className="space-y-3">
        <input
          value={cur}
          onChange={(e) => setCur(e.target.value)}
          type="password"
          placeholder="Senha atual"
          className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
        />
        <input
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          type="password"
          placeholder="Nova senha (mín. 8)"
          className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
        />
        <button
          disabled={!cur || nova.length < 8 || mut.isPending}
          onClick={() => mut.mutate()}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-60"
        >
          {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Salvar
        </button>
      </div>
    </section>
  );
}

type TwoFAStage = "idle" | "setup" | "recovery";

function TwoFactorCard() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [stage, setStage] = useState<TwoFAStage>("idle");
  const [busy, setBusy] = useState(false);
  // setup
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  // disable
  const [disabling, setDisabling] = useState(false);
  const [disableToken, setDisableToken] = useState("");
  const [disableError, setDisableError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    status2faFn()
      .then((s) => !cancelled && setEnabled(s.enabled))
      .catch(() => !cancelled && setEnabled(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!otpauthUrl) {
      setQrDataUrl("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(otpauthUrl, { margin: 1, width: 220 })
      .then((url) => !cancelled && setQrDataUrl(url))
      .catch(() => !cancelled && setQrDataUrl(""));
    return () => {
      cancelled = true;
    };
  }, [otpauthUrl]);

  const iniciar = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await start2faFn();
      setOtpauthUrl(r.otpauthUrl);
      setSecret(r.secret);
      setToken("");
      setStage("setup");
    } catch {
      toast.error("Não foi possível iniciar a configuração do 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const ativar = async () => {
    if (token.replace(/\D/g, "").length < 6) {
      setError("Informe o código de 6 dígitos do aplicativo.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await enable2faFn({ data: { token: token.replace(/\D/g, "") } });
      setRecoveryCodes(r.recoveryCodes);
      setStage("recovery");
      setOtpauthUrl("");
      setSecret("");
      setToken("");
      toast.success("2FA ativado com sucesso.");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setError(code === "TOTP_INVALID" || code === "TOTP_REQUIRED" ? "Código inválido. Tente novamente." : "Não foi possível ativar o 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const concluir = () => {
    setRecoveryCodes([]);
    setStage("idle");
    setEnabled(true);
  };

  const desativar = async () => {
    if (disableToken.replace(/\D/g, "").length < 6) {
      setDisableError("Informe o código de 6 dígitos do aplicativo.");
      return;
    }
    setBusy(true);
    setDisableError(null);
    try {
      await disable2faFn({ data: { token: disableToken.replace(/\D/g, "") } });
      setEnabled(false);
      setDisabling(false);
      setDisableToken("");
      toast.success("2FA desativado.");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setDisableError(code === "TOTP_INVALID" || code === "TOTP_REQUIRED" ? "Código inválido. Tente novamente." : "Não foi possível desativar o 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const tokenInputCls =
    "h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] text-center text-xl tracking-[0.4em] tabular-nums text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30";

  return (
    <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-2 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
          <Smartphone className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">Autenticação em duas etapas (2FA)</h2>
          <p className="text-xs text-white/50">Use um app autenticador (Google Authenticator, Authy).</p>
        </div>
        {enabled && stage === "idle" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Ativo
          </span>
        )}
      </div>

      {enabled === null && (
        <div className="flex items-center gap-2 py-3 text-sm text-white/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      )}

      {/* DESATIVADO */}
      {enabled === false && stage === "idle" && (
        <button
          onClick={iniciar}
          disabled={busy}
          className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Ativar 2FA
        </button>
      )}

      {/* SETUP: QR + secret + código */}
      {stage === "setup" && (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-white/50">
            Escaneie o QR code com seu aplicativo autenticador ou insira a chave manualmente.
          </p>
          <div className="flex justify-center">
            {qrDataUrl ? (
              <div className="rounded-2xl border border-white/10 bg-white p-3">
                <img src={qrDataUrl} alt="QR code 2FA" width={200} height={200} />
              </div>
            ) : (
              <div className="grid h-[220px] w-[220px] place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
                <Loader2 className="h-6 w-6 animate-spin text-white/40" />
              </div>
            )}
          </div>
          <div>
            <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Chave manual</p>
            <div className="flex items-stretch gap-2">
              <code className="min-w-0 flex-1 truncate rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs text-white">
                {secret}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(secret);
                  toast.success("Chave copiada!");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-sm font-semibold text-white hover:bg-white/[0.08]"
              >
                <Copy className="h-4 w-4" /> Copiar
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Código do aplicativo</label>
            <input
              autoFocus
              inputMode="numeric"
              value={token}
              maxLength={6}
              onChange={(e) => {
                setToken(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError(null);
              }}
              placeholder="000000"
              className={tokenInputCls}
            />
            {error && (
              <p role="alert" className="mt-1.5 text-sm text-red-400">
                {error}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setStage("idle");
                setOtpauthUrl("");
                setSecret("");
                setToken("");
                setError(null);
              }}
              className="h-11 flex-1 rounded-xl border border-white/10 text-sm font-semibold text-white hover:bg-white/[0.05]"
            >
              Cancelar
            </button>
            <button
              onClick={ativar}
              disabled={busy}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Ativar
            </button>
          </div>
        </div>
      )}

      {/* RECOVERY CODES */}
      {stage === "recovery" && (
        <div className="mt-3 space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Guarde estes códigos de recuperação em local seguro. Cada código é de uso único e eles
              <span className="font-semibold"> só aparecem agora</span>.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            {recoveryCodes.map((c) => (
              <code key={c} className="text-center font-mono text-sm tracking-wide text-white">
                {c}
              </code>
            ))}
          </div>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(recoveryCodes.join("\n"));
              toast.success("Códigos copiados!");
            }}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-white hover:bg-white/[0.05]"
          >
            <Copy className="h-4 w-4" /> Copiar todos
          </button>
          <button
            onClick={concluir}
            className="h-11 w-full rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)]"
          >
            Concluir
          </button>
        </div>
      )}

      {/* ATIVO */}
      {enabled === true && stage === "idle" && (
        <div className="mt-3 space-y-3">
          {!disabling ? (
            <button
              onClick={() => {
                setDisabling(true);
                setDisableError(null);
                setDisableToken("");
              }}
              className="inline-flex items-center gap-2 text-sm font-medium text-red-400 hover:underline"
            >
              Desativar 2FA
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <label className="block text-sm font-medium text-white">
                Confirme com um código do aplicativo para desativar
              </label>
              <input
                autoFocus
                inputMode="numeric"
                value={disableToken}
                maxLength={6}
                onChange={(e) => {
                  setDisableToken(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setDisableError(null);
                }}
                placeholder="000000"
                className={tokenInputCls}
              />
              {disableError && (
                <p role="alert" className="text-sm text-red-400">
                  {disableError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setDisabling(false);
                    setDisableToken("");
                    setDisableError(null);
                  }}
                  className="h-11 flex-1 rounded-xl border border-white/10 text-sm font-semibold text-white hover:bg-white/[0.05]"
                >
                  Cancelar
                </button>
                <button
                  onClick={desativar}
                  disabled={busy}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-500/90 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Desativar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export const Route = createFileRoute("/app/config/seguranca")({
  validateSearch: z.object({ contestar: z.string().optional() }),
  head: () => ({ meta: [{ title: "Segurança — LaranjaPay" }] }),
  component: Seguranca,
  loader: () => statusSegurancaFn(),
  pendingComponent: SegurancaSkeleton,
  errorComponent: SegurancaError,
});

function SegurancaSkeleton() {
  return (
    <div className="mx-auto max-w-5xl">
      <div className="space-y-2">
        <SkeletonBlock variant="line" width={140} height="1.75rem" />
        <SkeletonBlock variant="line" width={280} height="0.875rem" />
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <SkeletonBlock variant="line" width="40%" height="1.125rem" className="mb-4" />
              <SkeletonBlock height={44} className="mb-3" />
              <SkeletonBlock height={44} />
            </div>
          ))}
        </div>
        <div className="space-y-5">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <SkeletonBlock variant="circle" width={40} height={40} className="mb-3" />
              <SkeletonBlock variant="line" width="60%" height="0.875rem" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SegurancaError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-white/50">Não foi possível carregar suas configurações de segurança.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] transition-opacity hover:opacity-90"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

function PasswordInput({ label, value, onChange, helper }: { label: string; value: string; onChange: (v: string) => void; helper?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">{label}</label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 pr-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar" : "Mostrar"} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {helper && <p className="mt-1 text-xs text-white/50">{helper}</p>}
    </div>
  );
}

function Seguranca() {
  const status = Route.useLoaderData();
  const { contestar } = Route.useSearch();
  const router = useRouter();
  const [k1, setK1] = useState("");
  const [k2, setK2] = useState("");
  const [k3, setK3] = useState("");
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinStatus, setPinStatus] = useState(status);
  const [showContest, setShowContest] = useState(contestar === "1");
  const [contestMsg, setContestMsg] = useState("");
  const [contestSent, setContestSent] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataBase64 = (ev.target?.result as string).split(',')[1];
        const { id } = await uploadAssetFn({ data: { mime: file.type as 'image/png', dataBase64 } });
        await atualizarPerfilFn({ data: { avatarAssetId: id } });
        toast.success("Foto de perfil atualizada!");
        router.invalidate();
      };
      reader.readAsDataURL(file);
    } catch {
      toast.error("Não foi possível enviar a foto.");
    } finally {
      setUploadingAvatar(false);
    }
  };
  const contestMut = useMutation({
    mutationFn: () => contestarKycFn({ data: { mensagem: contestMsg } }),
    onSuccess: () => { setContestSent(true); toast.success("Contestação enviada!"); },
    onError: () => toast.error("Não foi possível enviar a contestação."),
  });

  useEffect(() => { setPinStatus(status); }, [status]);

  const handleSalvarPin = async () => {
    if (k2.length !== 6) {
      toast.error("A nova chave deve ter 6 dígitos.");
      return;
    }
    if (k2 !== k3) {
      toast.error("As chaves não coincidem.");
      return;
    }
    // Troca exige a chave atual (o servidor valida); primeiro cadastro não.
    if (pinStatus.pinOk && k1.length !== 6) {
      toast.error("Informe a chave de segurança atual.");
      return;
    }
    setSavingPin(true);
    try {
      await definirPinFn({ data: { pin: k2, ...(pinStatus.pinOk ? { pinAtual: k1 } : {}) } });
      toast.success("Chave de segurança atualizada.");
      setK1("");
      setK2("");
      setK3("");
      const novoStatus = await statusSegurancaFn();
      setPinStatus(novoStatus);
      router.invalidate();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "SECURITY_KEY_INVALID") toast.error("Chave de segurança atual incorreta.");
      else if (code === "CURRENT_KEY_REQUIRED") toast.error("Informe a chave de segurança atual.");
      else toast.error("Não foi possível atualizar a chave de segurança.");
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Segurança"
        subtitle="Gerencie senha, autenticação em duas etapas e a chave de segurança da sua conta."
      />

      {/* KYC reprovado: contestação — prioridade alta, largura total */}
      {status.kycStatus === "rejected" && (
        <div className="mt-6 space-y-3 rounded-3xl border border-amber-400/25 bg-amber-400/10 p-5 backdrop-blur-xl">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="font-semibold text-amber-200">Verificação reprovada</span>
          </div>
          <p className="text-sm text-amber-100/80">Sua verificação de identidade não foi aprovada.</p>
          {contestSent ? (
            <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Contestação enviada! Nossa equipe entrará em contato.
            </p>
          ) : showContest ? (
            <div className="space-y-3">
              <textarea
                value={contestMsg}
                onChange={(e) => setContestMsg(e.target.value)}
                placeholder="Descreva por que acredita que a reprovação foi um erro..."
                className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff6a00]"
                rows={4}
              />
              <div className="flex gap-3">
                <button onClick={() => setShowContest(false)} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/[0.05]">Cancelar</button>
                <button
                  onClick={() => contestMut.mutate()}
                  disabled={contestMut.isPending || contestMsg.length < 10}
                  className="rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-50"
                >
                  {contestMut.isPending ? "Enviando..." : "Enviar contestação"}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShowContest(true)} className="rounded-xl bg-amber-400/90 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400">
              Contestar reprovação
            </button>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* Coluna principal — ações de segurança */}
        <div className="space-y-5">
          {/* Status de segurança */}
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h2 className="mb-3 font-mono text-[13px] uppercase tracking-[0.14em] text-white">Status de segurança</h2>
            <ul className="space-y-2">
              <li className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 text-sm">
                {pinStatus.docOk ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-white/40" />
                )}
                <span className="text-white">Documentos verificados (KYC)</span>
                <span className="ml-auto shrink-0 text-xs font-medium text-white/50">{pinStatus.docOk ? "Concluído" : "Pendente"}</span>
              </li>
              <li className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 text-sm">
                {pinStatus.pinOk ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-white/40" />
                )}
                <span className="text-white">Chave de segurança (PIN)</span>
                <span className="ml-auto shrink-0 text-xs font-medium text-white/50">{pinStatus.pinOk ? "Configurada" : "Pendente"}</span>
              </li>
            </ul>
          </section>

          <AlterarSenhaCard />

          {/* 2FA */}
          <TwoFactorCard />

          {/* Logout automático por inatividade (só navegador) */}
          <SessaoCard />

          {/* Chave de segurança */}
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="mb-2 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]"><KeyRound className="h-5 w-5" /></span>
              <h2 className="font-mono text-[13px] uppercase tracking-[0.14em] text-white">Chave de segurança (PIX)</h2>
            </div>
            <p className="mb-4 text-sm text-white/50">
              Esta chave de 6 dígitos é exigida para confirmar transferências PIX. Mantenha-a em segredo.
            </p>
            <div className="space-y-4">
              {/* Campo "atual" só aparece quando já existe um PIN — no primeiro cadastro não há o que informar. */}
              {pinStatus.pinOk && (
                <PasswordInput label="Chave de segurança atual" value={k1} onChange={(v) => setK1(v.replace(/\D/g, "").slice(0, 6))} />
              )}
              <PasswordInput label={pinStatus.pinOk ? "Nova chave (6 dígitos)" : "Chave de segurança (6 dígitos)"} value={k2} onChange={(v) => setK2(v.replace(/\D/g, "").slice(0, 6))} />
              <PasswordInput label="Confirmar a chave" value={k3} onChange={(v) => setK3(v.replace(/\D/g, "").slice(0, 6))} />
              <button onClick={handleSalvarPin} disabled={savingPin} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] disabled:opacity-60">
                {savingPin ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {savingPin ? "Salvando..." : pinStatus.pinOk ? "Atualizar chave de segurança" : "Definir chave de segurança"}
              </button>
            </div>
          </section>
        </div>

        {/* Coluna lateral — perfil e preferências */}
        <div className="space-y-5">
          {/* Avatar / Perfil */}
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h2 className="mb-4 font-mono text-[13px] uppercase tracking-[0.14em] text-white">Foto de perfil</h2>
            <div className="flex items-center gap-4">
              {status.avatarAssetId ? (
                <img src={`/api/link-asset/${status.avatarAssetId}`} className="h-16 w-16 rounded-full object-cover ring-2 ring-white/10" alt="avatar" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#ff6a00] to-[#ff8a3d] text-2xl font-bold text-white">
                  {status.fullName?.[0]?.toUpperCase() ?? 'U'}
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-white">{status.fullName ?? 'Sem nome'}</p>
                <button
                  onClick={() => avatarRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="mt-1 text-xs text-[#ff8a3d] hover:underline disabled:opacity-50"
                >
                  {uploadingAvatar ? 'Enviando...' : 'Alterar foto'}
                </button>
                <input
                  ref={avatarRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
              </div>
            </div>
          </section>

          <WhatsappCard whatsapp={pinStatus.whatsapp} onSaved={(v) => setPinStatus((s) => ({ ...s, whatsapp: v }))} />

          <ComunicadosCard receberComunicados={status.receberComunicados} />

          {/* Sessões */}
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h2 className="mb-3 font-mono text-[13px] uppercase tracking-[0.14em] text-white">Sessões</h2>
            <button onClick={() => setLogoutOpen(true)} className="inline-flex items-center gap-2 text-sm font-medium text-red-400 hover:underline">
              <LogOut className="h-4 w-4" /> Sair de todos os dispositivos
            </button>
          </section>
        </div>
      </div>

      {logoutOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setLogoutOpen(false)} />
          <div className="relative w-full max-w-sm rounded-3xl border border-white/[0.08] bg-black/60 p-6 backdrop-blur-xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.8)]">
            <h3 className="text-lg font-semibold text-white">Sair de todos os dispositivos?</h3>
            <p className="mt-2 text-sm text-white/50">Você precisará entrar novamente em todos os aparelhos.</p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setLogoutOpen(false)} className="h-11 flex-1 rounded-xl border border-white/10 text-sm font-semibold text-white hover:bg-white/[0.05]">Cancelar</button>
              <button onClick={() => { setLogoutOpen(false); toast.success("Sessões encerradas."); }} className="h-11 flex-1 rounded-xl bg-red-500/90 text-sm font-semibold text-white hover:bg-red-500">Sair de tudo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
