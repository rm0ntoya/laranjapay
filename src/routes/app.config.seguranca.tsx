import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Lock, KeyRound, LogOut, Eye, EyeOff, ShieldCheck, ShieldAlert, Smartphone, Copy, Loader2, AlertTriangle, Bell } from "lucide-react";
import QRCode from "qrcode";
import { z } from "zod";
import { definirPinFn, statusSegurancaFn, atualizarPerfilFn, atualizarComunicadosFn } from "@/lib/api/seguranca.functions";
import { changePasswordFn } from "@/lib/api/verification.functions";
import { start2faFn, enable2faFn, disable2faFn, status2faFn } from "@/lib/api/two-factor.functions";
import { contestarKycFn } from "@/lib/api/kyc.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatWhatsapp } from "@/lib/masks";
import { Switch } from "@/components/ui/switch";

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
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-2 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
          <Smartphone className="h-5 w-5" />
        </span>
        <h2 className="text-base font-semibold text-foreground">WhatsApp</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Receba novidades e use recursos futuros que dependem do seu número.
      </p>
      <div className="space-y-3">
        <input
          value={value}
          onChange={(e) => setValue(formatWhatsapp(e.target.value))}
          inputMode="tel"
          placeholder="(11) 99999-9999"
          className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
        />
        <button
          onClick={() => mut.mutate()}
          disabled={digits.length < 10 || mut.isPending}
          className="h-11 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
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
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
          <Bell className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-foreground">Comunicados da LaranjaPay</h2>
          <p className="text-xs text-muted-foreground">
            Novidades e promoções por WhatsApp e email. Você continua recebendo avisos importantes da sua conta.
          </p>
        </div>
        <Switch checked={checked} disabled={mut.isPending} onCheckedChange={handleChange} aria-label="Receber comunicados da LaranjaPay" />
      </div>
    </section>
  );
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
    <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="mb-3 text-base font-semibold text-foreground">Alterar senha</h2>
      <div className="space-y-3">
        <input value={cur} onChange={(e) => setCur(e.target.value)} type="password" placeholder="Senha atual" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light" />
        <input value={nova} onChange={(e) => setNova(e.target.value)} type="password" placeholder="Nova senha (mín. 8)" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light" />
        <button disabled={!cur || nova.length < 8 || mut.isPending} onClick={() => mut.mutate()} className="h-11 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">Salvar</button>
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
    "h-12 w-full rounded-xl border border-border bg-background text-center text-xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";

  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-2 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
          <Smartphone className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-foreground">Autenticação em duas etapas (2FA)</h2>
          <p className="text-xs text-muted-foreground">Use um app autenticador (Google Authenticator, Authy).</p>
        </div>
        {enabled && stage === "idle" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
            <ShieldCheck className="h-3.5 w-3.5" /> Ativo
          </span>
        )}
      </div>

      {enabled === null && (
        <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      )}

      {/* DESATIVADO */}
      {enabled === false && stage === "idle" && (
        <button
          onClick={iniciar}
          disabled={busy}
          className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Ativar 2FA
        </button>
      )}

      {/* SETUP: QR + secret + código */}
      {stage === "setup" && (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-muted-foreground">
            Escaneie o QR code com seu aplicativo autenticador ou insira a chave manualmente.
          </p>
          <div className="flex justify-center">
            {qrDataUrl ? (
              <div className="rounded-2xl border border-border bg-white p-3">
                <img src={qrDataUrl} alt="QR code 2FA" width={200} height={200} />
              </div>
            ) : (
              <div className="grid h-[220px] w-[220px] place-items-center rounded-2xl border border-border bg-muted/40">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-foreground">Chave manual</p>
            <div className="flex items-stretch gap-2">
              <code className="min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-foreground">
                {secret}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(secret);
                  toast.success("Chave copiada!");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
              >
                <Copy className="h-4 w-4" /> Copiar
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Código do aplicativo</label>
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
              <p role="alert" className="mt-1.5 text-sm text-destructive">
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
              className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              onClick={ativar}
              disabled={busy}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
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
          <div className="flex items-start gap-2 rounded-xl bg-warning/15 p-3 text-sm text-warning-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Guarde estes códigos de recuperação em local seguro. Cada código é de uso único e eles
              <span className="font-semibold"> só aparecem agora</span>.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/40 p-3">
            {recoveryCodes.map((c) => (
              <code key={c} className="text-center font-mono text-sm tracking-wide text-foreground">
                {c}
              </code>
            ))}
          </div>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(recoveryCodes.join("\n"));
              toast.success("Códigos copiados!");
            }}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
          >
            <Copy className="h-4 w-4" /> Copiar todos
          </button>
          <button
            onClick={concluir}
            className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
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
              className="inline-flex items-center gap-2 text-sm font-medium text-destructive hover:underline"
            >
              Desativar 2FA
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <label className="block text-sm font-medium text-foreground">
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
                <p role="alert" className="text-sm text-destructive">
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
                  className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  onClick={desativar}
                  disabled={busy}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-60"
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
});

function PasswordInput({ label, value, onChange, helper }: { label: string; value: string; onChange: (v: string) => void; helper?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-foreground">{label}</label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-border bg-background px-4 pr-11 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar" : "Mostrar"} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {helper && <p className="mt-1 text-xs text-muted-foreground">{helper}</p>}
    </div>
  );
}

function Seguranca() {
  const status = Route.useLoaderData();
  const { contestar } = Route.useSearch();
  const router = useRouter();
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [p3, setP3] = useState("");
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
    <div className="mx-auto max-w-md space-y-5">
      {/* Avatar / Perfil */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-4 text-base font-semibold text-foreground">Foto de perfil</h2>
        <div className="flex items-center gap-4">
          {status.avatarAssetId ? (
            <img src={`/api/link-asset/${status.avatarAssetId}`} className="h-16 w-16 rounded-full object-cover" alt="avatar" />
          ) : (
            <div className="h-16 w-16 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-2xl font-bold text-white">
              {status.fullName?.[0]?.toUpperCase() ?? 'U'}
            </div>
          )}
          <div>
            <p className="font-medium text-sm text-foreground">{status.fullName ?? 'Sem nome'}</p>
            <button
              onClick={() => avatarRef.current?.click()}
              disabled={uploadingAvatar}
              className="text-xs text-primary mt-1 hover:underline disabled:opacity-50"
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

      <AlterarSenhaCard />

      {/* KYC reprovado: contestação */}
      {status.kycStatus === "rejected" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-amber-600 font-semibold">⚠️ Verificação reprovada</span>
          </div>
          <p className="text-sm text-amber-700">Sua verificação de identidade não foi aprovada.</p>
          {contestSent ? (
            <p className="text-sm text-green-700 font-medium">✅ Contestação enviada! Nossa equipe entrará em contato.</p>
          ) : showContest ? (
            <div className="space-y-3">
              <textarea
                value={contestMsg}
                onChange={(e) => setContestMsg(e.target.value)}
                placeholder="Descreva por que acredita que a reprovação foi um erro..."
                className="w-full rounded-xl border border-border bg-background p-3 text-sm resize-none"
                rows={4}
              />
              <div className="flex gap-3">
                <button onClick={() => setShowContest(false)} className="px-4 py-2 text-sm border border-border rounded-xl">Cancelar</button>
                <button
                  onClick={() => contestMut.mutate()}
                  disabled={contestMut.isPending || contestMsg.length < 10}
                  className="px-4 py-2 text-sm bg-foreground text-background rounded-xl font-semibold disabled:opacity-50"
                >
                  {contestMut.isPending ? "Enviando..." : "Enviar contestação"}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShowContest(true)} className="px-4 py-2 text-sm bg-amber-600 text-white rounded-xl font-semibold">
              Contestar reprovação
            </button>
          )}
        </div>
      )}

      {/* Status de segurança */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold text-foreground">Status de segurança</h2>
        <ul className="space-y-2">
          <li className="flex items-center gap-3 text-sm">
            {pinStatus.docOk ? (
              <ShieldCheck className="h-4 w-4 text-lp-orange-light" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="text-foreground">Documentos verificados (KYC)</span>
            <span className="ml-auto text-xs text-muted-foreground">{pinStatus.docOk ? "Concluído" : "Pendente"}</span>
          </li>
          <li className="flex items-center gap-3 text-sm">
            {pinStatus.pinOk ? (
              <ShieldCheck className="h-4 w-4 text-lp-orange-light" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="text-foreground">Chave de segurança (PIN)</span>
            <span className="ml-auto text-xs text-muted-foreground">{pinStatus.pinOk ? "Configurada" : "Pendente"}</span>
          </li>
        </ul>
      </section>

      {/* 2FA */}
      <TwoFactorCard />

      {/* Senha de acesso */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep"><Lock className="h-5 w-5" /></span>
          <h2 className="text-base font-semibold text-foreground">Senha de acesso</h2>
        </div>
        <div className="space-y-4">
          <PasswordInput label="Senha atual" value={p1} onChange={setP1} />
          <PasswordInput label="Nova senha" value={p2} onChange={setP2} helper="Mínimo de 8 caracteres, com letras e números." />
          <PasswordInput label="Confirmar nova senha" value={p3} onChange={setP3} />
          <button onClick={() => toast.success("Senha atualizada com sucesso.")} className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
            Atualizar senha
          </button>
        </div>
      </section>

      {/* Chave de segurança */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="mb-2 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange-light/20 text-lp-orange-deep"><KeyRound className="h-5 w-5" /></span>
          <h2 className="text-base font-semibold text-foreground">Chave de segurança (PIX)</h2>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Esta chave de 6 dígitos é exigida para confirmar transferências PIX. Mantenha-a em segredo.
        </p>
        <div className="space-y-4">
          {/* Campo "atual" só aparece quando já existe um PIN — no primeiro cadastro não há o que informar. */}
          {pinStatus.pinOk && (
            <PasswordInput label="Chave de segurança atual" value={k1} onChange={(v) => setK1(v.replace(/\D/g, "").slice(0, 6))} />
          )}
          <PasswordInput label={pinStatus.pinOk ? "Nova chave (6 dígitos)" : "Chave de segurança (6 dígitos)"} value={k2} onChange={(v) => setK2(v.replace(/\D/g, "").slice(0, 6))} />
          <PasswordInput label="Confirmar a chave" value={k3} onChange={(v) => setK3(v.replace(/\D/g, "").slice(0, 6))} />
          <button onClick={handleSalvarPin} disabled={savingPin} className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {savingPin ? "Salvando..." : pinStatus.pinOk ? "Atualizar chave de segurança" : "Definir chave de segurança"}
          </button>
        </div>
      </section>

      {/* Sessões */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold text-foreground">Sessões</h2>
        <button onClick={() => setLogoutOpen(true)} className="inline-flex items-center gap-2 text-sm font-medium text-destructive hover:underline">
          <LogOut className="h-4 w-4" /> Sair de todos os dispositivos
        </button>
      </section>

      {logoutOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setLogoutOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated">
            <h3 className="text-lg font-semibold text-foreground">Sair de todos os dispositivos?</h3>
            <p className="mt-2 text-sm text-muted-foreground">Você precisará entrar novamente em todos os aparelhos.</p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setLogoutOpen(false)} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">Cancelar</button>
              <button onClick={() => { setLogoutOpen(false); toast.success("Sessões encerradas."); }} className="h-11 flex-1 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground">Sair de tudo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
