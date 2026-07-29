import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient, type UseQueryResult, type QueryClient } from "@tanstack/react-query";
import { Download, Zap, Copy, Check, Trash2, CalendarPlus, Infinity as InfinityIcon, Unlink, RefreshCw, KeyRound, Link2, UserPlus, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Button } from "@/components/ui/button";
import {
  listarContasLovableFn, criarContaLovableFn, estenderAcessoLovableFn,
  desvincularDispositivoLovableFn, deletarContaLovableFn, reenviarProvisionamentoLovableFn,
  criarLinkLovableFn, listarLinksLovableFn,
} from "@/lib/api/lovable.functions";

export const Route = createFileRoute("/app/lovable")({
  head: () => ({ meta: [{ title: "Créditos Infinitos Lovable — LaranjaPay" }] }),
  component: LovablePage,
});

type ContasQuery = UseQueryResult<Awaited<ReturnType<typeof listarContasLovableFn>>>;
type LinksQuery = UseQueryResult<Awaited<ReturnType<typeof listarLinksLovableFn>>>;

/** Opções de validade. null = vitalício; -1 = "personalizado" (abre input de dias). */
const VALIDADES: { label: string; value: number | null }[] = [
  { label: "Vitalício", value: null },
  { label: "7 dias", value: 7 },
  { label: "30 dias", value: 30 },
  { label: "90 dias", value: 90 },
  { label: "365 dias", value: 365 },
];

const inputCls =
  "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";
const selectCls =
  "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";
const labelCls = "mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarValidade(iso: string | Date | null): string {
  if (!iso) return "Vitalício";
  return new Date(iso).toLocaleDateString("pt-BR");
}

function LovablePage() {
  const qc = useQueryClient();
  const contasQ = useQuery({ queryKey: ["lovable", "contas"], queryFn: () => listarContasLovableFn() });
  const linksQ = useQuery({ queryKey: ["lovable", "links"], queryFn: () => listarLinksLovableFn() });

  const extensionUrl = contasQ.data?.extensionUrl ?? "";
  const feeBps = contasQ.data?.feeBps ?? 2000;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Créditos Infinitos Lovable"
        subtitle="Crie contas com acesso ilimitado à extensão de créditos infinitos da Lovable e venda o acesso com links de revenda."
      />

      {/* Banner / CTA de download */}
      <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
        <img
          src="/images/lovable-banner.png"
          alt="Créditos Infinitos Lovable"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/30 via-[#050505]/70 to-[#050505]" />
        <div className="relative z-10 max-w-2xl p-8 md:p-10">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff8a3d]">
            <Zap className="h-3.5 w-3.5" /> Extensão
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Créditos Infinitos Lovable
          </h2>
          <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-white/70">
            Instale a extensão, entre com a conta gerada abaixo e desbloqueie créditos infinitos direto no Lovable.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              disabled={!extensionUrl}
              onClick={() => extensionUrl && window.open(extensionUrl, "_blank", "noopener")}
              className="h-11 bg-gradient-to-r from-[#FF6A00] to-[#FF8A1F] px-5 text-[#050505] hover:opacity-90"
            >
              <Download className="h-4 w-4" />
              Baixar Extensão
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                window.open(
                  `https://wa.me/5511952029464?text=${encodeURIComponent("Olá! Preciso de ajuda com os Créditos Infinitos Lovable.")}`,
                  "_blank",
                  "noopener",
                )
              }
              className="h-11 border-white/20 bg-white/[0.06] px-5 text-white hover:bg-white/[0.12]"
            >
              <MessageCircle className="h-4 w-4" />
              Conversar WhatsApp
            </Button>
          </div>
          {!extensionUrl && (
            <p className="mt-3 text-xs text-white/50">
              O link de download ainda não foi configurado pelo administrador.
            </p>
          )}
        </div>
      </div>

      <ContasSection query={contasQ} qc={qc} />
      <LinksSection query={linksQ} qc={qc} feeBps={feeBps} />
    </div>
  );
}

function ContasSection({ query, qc }: { query: ContasQuery; qc: QueryClient }) {
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [validade, setValidade] = useState<number | null>(30);
  const [diasCustom, setDiasCustom] = useState("");
  const [custom, setCustom] = useState(false);
  const [senhaGerada, setSenhaGerada] = useState<{ email: string; password: string } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; email: string } | null>(null);
  const [confirmInput, setConfirmInput] = useState("");

  const invalidate = () => qc.invalidateQueries({ queryKey: ["lovable"] });

  const criar = useMutation({
    mutationFn: (v: { email: string; name?: string; accessDays: number | null }) =>
      criarContaLovableFn({ data: v }),
    onSuccess: (res) => {
      setSenhaGerada({ email: res.conta.email, password: res.password });
      setEmail("");
      setNome("");
      setCustom(false);
      setDiasCustom("");
      invalidate();
      toast.success("Conta criada");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const estender = useMutation({
    mutationFn: (v: { id: string; accessDays: number | null }) => estenderAcessoLovableFn({ data: v }),
    onSuccess: () => {
      invalidate();
      toast.success("Validade atualizada");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const desvincular = useMutation({
    mutationFn: (id: string) => desvincularDispositivoLovableFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Dispositivo desvinculado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletar = useMutation({
    mutationFn: (id: string) => deletarContaLovableFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Conta deletada");
      setConfirmDelete(null);
      setConfirmInput("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reenviar = useMutation({
    mutationFn: (id: string) => reenviarProvisionamentoLovableFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Conta provisionada e e-mail enviado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const diasCustomValido = custom ? Number(diasCustom) > 0 : true;
  const podeCriar = email.trim().length > 0 && diasCustomValido && !criar.isPending;

  function handleCriar() {
    if (!podeCriar) return;
    criar.mutate({
      email: email.trim(),
      name: nome.trim() || undefined,
      accessDays: custom ? Number(diasCustom) : validade,
    });
  }

  const contas = query.data?.contas ?? [];

  return (
    <GlassCard>
      <div className="flex items-center gap-2">
        <UserPlus className="h-4 w-4 text-[#ff8a3d]" />
        <SectionLabel>Minhas contas</SectionLabel>
      </div>
      <p className="mt-1.5 text-sm text-white/50">
        Crie contas com acesso à extensão — manualmente ou pra revender via link.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.4fr_1fr_auto] lg:items-end">
        <label className="block">
          <span className={labelCls}>E-mail da conta</span>
          <input
            className={inputCls}
            placeholder="cliente@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCriar()}
          />
        </label>
        <label className="block">
          <span className={labelCls}>
            Nome <span className="normal-case tracking-normal text-white/30">(opcional)</span>
          </span>
          <input
            className={inputCls}
            placeholder="Nome do cliente"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCriar()}
          />
        </label>
        <label className="block">
          <span className={labelCls}>Validade</span>
          <select
            className={selectCls}
            value={custom ? "custom" : String(validade)}
            onChange={(e) => {
              if (e.target.value === "custom") {
                setCustom(true);
                return;
              }
              setCustom(false);
              setValidade(e.target.value === "null" ? null : Number(e.target.value));
            }}
          >
            {VALIDADES.map((v) => (
              <option key={String(v.value)} value={String(v.value)}>
                {v.label}
              </option>
            ))}
            <option value="custom">Personalizado…</option>
          </select>
        </label>
        <Button disabled={!podeCriar} onClick={handleCriar} className="h-11">
          <UserPlus className="h-4 w-4" />
          Criar conta
        </Button>
      </div>

      {custom && (
        <label className="mt-3 block max-w-[200px]">
          <span className={labelCls}>Dias de acesso</span>
          <input
            className={inputCls}
            type="number"
            min={1}
            max={36500}
            placeholder="Ex.: 45"
            value={diasCustom}
            onChange={(e) => setDiasCustom(e.target.value)}
          />
        </label>
      )}

      {senhaGerada && (
        <div className="mt-5 rounded-2xl border border-[#ff6a00]/30 bg-[#ff6a00]/[0.08] p-4">
          <p className="flex items-center gap-1.5 text-sm text-white/80">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#ff8a3d]" />
            Guarde a senha agora — ela não será exibida de novo e não existe recuperação.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-black/30 px-3.5 py-2.5 font-mono text-[13px]">
            <span className="text-white/80">{senhaGerada.email}</span>
            <span className="text-white/25">·</span>
            <span className="text-[#ff8a3d]">{senhaGerada.password}</span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(`${senhaGerada.email} / ${senhaGerada.password}`);
                setCopiedCred(true);
                toast.success("Credencial copiada");
                setTimeout(() => setCopiedCred(false), 1500);
              }}
              className="ml-auto grid h-7 w-7 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white"
              aria-label="Copiar credencial"
            >
              {copiedCred ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {query.data?.stale && (
        <p className="mt-4 text-xs text-amber-400">
          Não foi possível confirmar a validade das contas agora — os dados abaixo podem estar desatualizados.
        </p>
      )}

      <div className="mt-6 space-y-2">
        {query.isLoading ? (
          <p className="text-sm text-white/50">Carregando contas...</p>
        ) : contas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] py-12 text-center">
            <UserPlus className="mx-auto h-7 w-7 text-white/20" />
            <p className="mt-3 text-sm font-medium text-white/60">Nenhuma conta ainda</p>
            <p className="mt-1 text-[13px] text-white/35">Crie a primeira conta acima.</p>
          </div>
        ) : (
          contas.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/30 p-4 transition-colors hover:border-white/[0.12]"
            >
              <div className="min-w-[220px] flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-white">{c.email}</span>
                  {c.status === "failed" && (
                    <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-red-400">
                      Falhou
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-white/50">
                  <span>{formatarValidade(c.accessExpiresAt)}</span>
                  <span className="text-white/25">·</span>
                  <span>{c.source === "sale" ? "Venda" : "Manual"}</span>
                  <span className="text-white/25">·</span>
                  <span>{c.deviceBound ? "Dispositivo vinculado" : "Sem dispositivo"}</span>
                </div>
                {c.status === "failed" && c.failureReason && (
                  <p className="mt-1 text-xs text-red-400/90">Motivo: {c.failureReason}</p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {c.status === "failed" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={reenviar.isPending}
                    onClick={() => reenviar.mutate(c.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reenviar
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={estender.isPending}
                      onClick={() => estender.mutate({ id: c.id, accessDays: 30 })}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> +30 dias
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={estender.isPending}
                      onClick={() => estender.mutate({ id: c.id, accessDays: null })}
                    >
                      <InfinityIcon className="h-3.5 w-3.5" /> Vitalícia
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!c.deviceBound || desvincular.isPending}
                      onClick={() => desvincular.mutate(c.id)}
                    >
                      <Unlink className="h-3.5 w-3.5" /> Desvincular
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setConfirmDelete({ id: c.id, email: c.email });
                    setConfirmInput("");
                  }}
                  aria-label="Excluir conta"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full bg-red-500/15 text-red-400">
              <Trash2 className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-white">Excluir conta?</h3>
            <p className="mt-1.5 text-sm text-white/55">
              Digite <span className="font-medium text-white/85">{confirmDelete.email}</span> para confirmar. Essa
              ação não pode ser desfeita.
            </p>
            <input
              className={`${inputCls} mt-4`}
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={confirmDelete.email}
              autoFocus
            />
            <div className="mt-4 flex gap-3">
              <Button variant="outline" className="h-11 flex-1" onClick={() => setConfirmDelete(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                className="h-11 flex-1"
                disabled={confirmInput !== confirmDelete.email || deletar.isPending}
                onClick={() => deletar.mutate(confirmDelete.id)}
              >
                Excluir
              </Button>
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  );
}

function LinksSection({ query, qc, feeBps }: { query: LinksQuery; qc: QueryClient; feeBps: number }) {
  const [titulo, setTitulo] = useState("Créditos Infinitos Lovable");
  const [valor, setValor] = useState("");
  const [dias, setDias] = useState<number | null>(30);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const valorCents = Math.round((Number(valor.replace(",", ".")) || 0) * 100);
  const taxaCents = Math.ceil((valorCents * feeBps) / 10000);
  const recebeCents = Math.max(valorCents - taxaCents, 0);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const criar = useMutation({
    mutationFn: () => criarLinkLovableFn({ data: { title: titulo, amountCents: valorCents, accessDays: dias } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["lovable", "links"] });
      navigator.clipboard.writeText(`${origin}/pay/${res.slug}`);
      toast.success("Link criado e copiado");
      setValor("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function copiarLink(slug: string) {
    navigator.clipboard.writeText(`${origin}/pay/${slug}`);
    setCopiedSlug(slug);
    toast.success("Link copiado");
    setTimeout(() => setCopiedSlug(null), 1500);
  }

  const links = query.data?.links ?? [];

  return (
    <GlassCard>
      <div className="flex items-center gap-2">
        <Link2 className="h-4 w-4 text-[#ff8a3d]" />
        <SectionLabel>Links de revenda</SectionLabel>
      </div>
      <p className="mt-1.5 text-sm text-white/50">
        Quem pagar pelo seu link recebe a credencial de acesso por e-mail automaticamente.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_auto] lg:items-end">
        <label className="block">
          <span className={labelCls}>Título</span>
          <input className={inputCls} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelCls}>Valor (R$)</span>
          <input
            className={inputCls}
            placeholder="97,00"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
        </label>
        <label className="block">
          <span className={labelCls}>Validade</span>
          <select className={selectCls} value={String(dias)} onChange={(e) => setDias(e.target.value === "null" ? null : Number(e.target.value))}>
            {VALIDADES.map((v) => (
              <option key={String(v.value)} value={String(v.value)}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <Button disabled={criar.isPending || valorCents < 500 || !titulo.trim()} onClick={() => criar.mutate()} className="h-11">
          <Link2 className="h-4 w-4" />
          Gerar link
        </Button>
      </div>

      {valor.length > 0 && valorCents < 500 ? (
        <p className="mt-3 text-xs text-amber-400">O valor mínimo para um link é {brl(500)}.</p>
      ) : valorCents >= 500 ? (
        <p className="mt-3 text-sm text-white/70">
          Comprador paga <strong className="text-white">{brl(valorCents)}</strong> · você recebe{" "}
          <strong className="text-[#ff8a3d]">{brl(recebeCents)}</strong>{" "}
          <span className="text-white/40">(taxa {(feeBps / 100).toFixed(0)}%)</span>
        </p>
      ) : null}

      <div className="mt-6 space-y-2">
        {query.isLoading ? (
          <p className="text-sm text-white/50">Carregando links...</p>
        ) : links.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] py-12 text-center">
            <Link2 className="mx-auto h-7 w-7 text-white/20" />
            <p className="mt-3 text-sm font-medium text-white/60">Nenhum link de revenda ainda</p>
            <p className="mt-1 text-[13px] text-white/35">Gere o primeiro link acima.</p>
          </div>
        ) : (
          links.map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/30 p-4 transition-colors hover:border-white/[0.12]"
            >
              <div className="min-w-[220px] flex-1">
                <p className="truncate font-medium text-white">{l.title}</p>
                <p className="mt-0.5 truncate font-mono text-[12px] text-white/40">{origin}/pay/{l.slug}</p>
                <p className="mt-1 text-xs text-white/55">
                  {brl(l.amountCents)} · {l.accessDays === null ? "Vitalício" : `${l.accessDays} dias`} ·{" "}
                  {l.vendas} venda{l.vendas === 1 ? "" : "s"} · recebido {brl(l.recebidoCents)}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => copiarLink(l.slug)}>
                {copiedSlug === l.slug ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                Copiar link
              </Button>
            </div>
          ))
        )}
      </div>
    </GlassCard>
  );
}
