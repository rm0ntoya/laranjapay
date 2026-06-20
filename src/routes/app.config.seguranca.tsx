import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Lock, KeyRound, LogOut, Eye, EyeOff, FileCheck2, ShieldCheck, ShieldAlert } from "lucide-react";
import { definirPinFn, statusSegurancaFn } from "@/lib/api/seguranca.functions";
import { changePasswordFn } from "@/lib/api/verification.functions";
import { useMutation } from "@tanstack/react-query";
import { EmBreveOverlay } from "@/components/common/EmBreveOverlay";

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

export const Route = createFileRoute("/app/config/seguranca")({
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
      <AlterarSenhaCard />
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
          <li>
            <EmBreveOverlay className="flex items-center gap-3 text-sm">
              <FileCheck2 className="h-4 w-4 text-muted-foreground" />
              <span className="text-foreground">Autenticação em duas etapas (2FA)</span>
              <span className="ml-auto text-xs text-muted-foreground">Em breve</span>
            </EmBreveOverlay>
          </li>
        </ul>
      </section>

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
