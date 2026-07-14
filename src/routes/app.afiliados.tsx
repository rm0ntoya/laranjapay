import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Gift, Copy, Check, SlidersHorizontal, Wallet, Percent, Users, ArrowDownLeft, ArrowUpRight, X, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { getMeuAfiliadoFn, listarMinhasComissoesFn, listarMeusSaquesFn, listarMinhasTransacoesDemoFn, solicitarSaqueFn } from "@/lib/api/affiliate.functions";
import { centsToReais, reaisToCents } from "@/adapters/money";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/afiliados")({
  head: () => ({ meta: [{ title: "Afiliados — LaranjaPay" }] }),
  component: AfiliadosPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

const formatData = (value: string | Date) =>
  new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

const COMISSAO_LABEL: Record<string, { label: string; className: string }> = {
  pendente: { label: "Pendente", className: "bg-white/[0.08] text-white/50" },
  disponivel: { label: "Disponível", className: "bg-emerald-500/15 text-emerald-400" },
  paga: { label: "Paga", className: "bg-[#ff8a3d]/15 text-[#ff8a3d]" },
  cancelada: { label: "Cancelada", className: "bg-red-500/15 text-red-400" },
  bloqueada: { label: "Bloqueada", className: "bg-red-500/15 text-red-400" },
  em_analise: { label: "Em análise", className: "bg-[#ffb566]/15 text-[#ffb566]" },
};

const SAQUE_LABEL: Record<string, { label: string; className: string }> = {
  solicitado: { label: "Solicitado", className: "bg-[#ffb566]/15 text-[#ffb566]" },
  aprovado: { label: "Aprovado", className: "bg-[#ff8a3d]/15 text-[#ff8a3d]" },
  pago: { label: "Pago", className: "bg-emerald-500/15 text-emerald-400" },
  recusado: { label: "Recusado", className: "bg-red-500/15 text-red-400" },
};

const comissaoBadge = (status: string) => COMISSAO_LABEL[status] ?? { label: status, className: "bg-white/[0.08] text-white/50" };
const saqueBadge = (status: string) => SAQUE_LABEL[status] ?? { label: status, className: "bg-white/[0.08] text-white/50" };

function AfiliadosPage() {
  const qc = useQueryClient();
  const [modo, setModo] = useState<"padrao" | "alternativo">("padrao");
  const [copiado, setCopiado] = useState(false);
  const [dialogAberto, setDialogAberto] = useState(false);
  const [valor, setValor] = useState("");
  const [chavePix, setChavePix] = useState("");

  const { data: afiliado, isLoading } = useQuery({ queryKey: ["meu-afiliado"], queryFn: () => getMeuAfiliadoFn() });
  const { data: comissoes = [] } = useQuery({ queryKey: ["minhas-comissoes"], queryFn: () => listarMinhasComissoesFn() });
  const { data: saques = [] } = useQuery({ queryKey: ["meus-saques"], queryFn: () => listarMeusSaquesFn() });
  const { data: transacoesDemo = [] } = useQuery({
    queryKey: ["minhas-transacoes-demo"],
    queryFn: () => listarMinhasTransacoesDemoFn(),
    enabled: !!afiliado?.canWithdrawDemoBalance,
  });

  const alternativo = modo === "alternativo";

  const solicitar = useMutation({
    mutationFn: () => solicitarSaqueFn({ data: { amountCents: reaisToCents(Number(valor.replace(",", "."))), pixKey: chavePix.trim() } }),
    onSuccess: () => {
      toast.success("Saque solicitado! Aguarde a aprovação.");
      setDialogAberto(false);
      setValor("");
      setChavePix("");
      qc.invalidateQueries({ queryKey: ["meu-afiliado"] });
      qc.invalidateQueries({ queryKey: ["meus-saques"] });
      qc.invalidateQueries({ queryKey: ["minhas-comissoes"] });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao solicitar saque."),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando...</p>;
  }

  if (!afiliado) {
    return (
      <EmptyState
        icon={Gift}
        title="Você ainda não é afiliado"
        description="Fale com o time LaranjaPay para liberar seu acesso ao programa de afiliados."
      />
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = `${origin}/r/${afiliado.code}`;
  const saldoExibido = alternativo ? afiliado.demoBalanceCents : afiliado.saldoDisponivelCents;
  const podeSacar = afiliado.saldoDisponivelCents >= afiliado.withdrawalMinCents;

  const copiarLink = () => {
    navigator.clipboard?.writeText(link);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Hero com link de indicação */}
      <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#1a0e05] via-black to-black">
        <div className="grid gap-0 lg:grid-cols-[1.3fr_1fr]">
          <div className="p-7 sm:p-9">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white">
                <Gift className="h-5 w-5" />
              </span>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">Programa de afiliados</p>
            </div>
            <h2 className="mt-4 text-2xl font-medium tracking-tight text-white sm:text-3xl">
              Indique e ganhe {(afiliado.commissionRateBps / 100).toFixed(2).replace(/\.00$/, "")}% de comissão
            </h2>
            <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-white/55">
              Compartilhe seu link exclusivo. A cada venda feita por quem se cadastrar através dele, você recebe uma comissão automática.
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.03] px-4 py-3">
                <span className="truncate font-mono text-[13px] text-white/75">{link}</span>
              </div>
              <button
                onClick={copiarLink}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#ff8a3d]/40 bg-[#ff8a3d]/10 px-4 py-3 text-[13px] font-semibold text-[#ff8a3d] transition-colors hover:bg-[#ff8a3d]/20"
              >
                {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiado ? "Copiado" : "Copiar link"}
              </button>
            </div>
            <p className="mt-2 font-mono text-[11px] text-white/30">Código: {afiliado.code}</p>
          </div>

          <div className="flex flex-col justify-center gap-4 border-t border-white/[0.06] bg-black/30 p-7 sm:p-9 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                {alternativo ? "Saldo demonstração" : "Saldo disponível"}
              </p>
              {afiliado.canWithdrawDemoBalance && (
                <button
                  onClick={() => setModo((m) => (m === "padrao" ? "alternativo" : "padrao"))}
                  title="Alternar visão"
                  aria-label="Alternar visualização"
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-4xl font-semibold tabular-nums text-white">{brl(saldoExibido)}</p>
            <button
              onClick={() => setDialogAberto(true)}
              disabled={alternativo || !podeSacar}
              className="w-full rounded-2xl bg-gradient-brand py-3 text-[13.5px] font-semibold text-primary-foreground shadow-soft transition-shadow hover:shadow-elevated disabled:cursor-not-allowed disabled:opacity-40"
            >
              Solicitar saque
            </button>
            {!alternativo && !podeSacar && (
              <p className="text-center text-[11.5px] text-white/35">Mínimo de {brl(afiliado.withdrawalMinCents)} para sacar</p>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-white/40"><Wallet className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Saldo disponível</p></div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{brl(afiliado.saldoDisponivelCents)}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-white/40"><Percent className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Comissão</p></div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{(afiliado.commissionRateBps / 100).toFixed(2)}%</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-white/40"><Users className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Indicações</p></div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-white">
            {alternativo ? transacoesDemo.filter((t) => t.type === "entrada").length : comissoes.length}
          </p>
        </div>
      </div>

      {!alternativo ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Comissões</h3>
            {comissoes.length === 0 ? (
              <p className="mt-6 text-center text-sm text-white/35">Nenhuma comissão ainda.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-white/35">
                      <th className="pb-2 font-normal">Data</th>
                      <th className="pb-2 font-normal">Transação</th>
                      <th className="pb-2 font-normal">Comissão</th>
                      <th className="pb-2 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comissoes.map((c) => {
                      const badge = comissaoBadge(c.status);
                      return (
                        <tr key={c.id} className="border-b border-white/[0.04] last:border-0">
                          <td className="py-2.5 text-white/60">{formatData(c.createdAt)}</td>
                          <td className="py-2.5 tabular-nums text-white/70">{brl(c.transactionAmountCents)}</td>
                          <td className="py-2.5 font-semibold tabular-nums text-white">{brl(c.commissionCents)}</td>
                          <td className="py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Histórico de saques</h3>
            {saques.length === 0 ? (
              <p className="mt-6 text-center text-sm text-white/35">Nenhum saque ainda.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-white/35">
                      <th className="pb-2 font-normal">Data</th>
                      <th className="pb-2 font-normal">Valor</th>
                      <th className="pb-2 font-normal">Chave PIX</th>
                      <th className="pb-2 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {saques.map((s) => {
                      const badge = saqueBadge(s.status);
                      return (
                        <tr key={s.id} className="border-b border-white/[0.04] last:border-0">
                          <td className="py-2.5 text-white/60">{formatData(s.createdAt)}</td>
                          <td className="py-2.5 font-semibold tabular-nums text-white">{brl(s.amountCents)}</td>
                          <td className="py-2.5 font-mono text-[12px] text-white/60">{s.pixKey}</td>
                          <td className="py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Extrato</h3>
          {transacoesDemo.length === 0 ? (
            <p className="mt-6 text-center text-sm text-white/35">Nenhuma movimentação ainda.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-white/35">
                    <th className="pb-2 font-normal">Data</th>
                    <th className="pb-2 font-normal">Descrição</th>
                    <th className="pb-2 font-normal">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {transacoesDemo.map((t) => (
                    <tr key={t.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="py-2.5 text-white/60">{formatData(t.createdAt)}</td>
                      <td className="py-2.5 text-white/70">{t.description}</td>
                      <td className={`flex items-center gap-1 py-2.5 font-semibold tabular-nums ${t.type === "entrada" ? "text-emerald-400" : "text-red-400"}`}>
                        {t.type === "entrada" ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                        {t.type === "entrada" ? "+" : "-"}{brl(t.amountCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Banner */}
      <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
        <img
          src="/images/bobo-da-corte.png"
          alt="Pintura de um bobo da corte sentado sozinho à mesa, em tons de laranja"
          className="h-[180px] w-full object-cover sm:h-[220px]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Ganhe indicando</p>
          <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Sua rede, sua renda</h3>
          <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
            Quanto mais gente você traz pra LaranjaPay, mais comissão cai automaticamente na sua conta.
          </p>
        </div>
      </div>

      {dialogAberto && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setDialogAberto(false)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium tracking-tight text-white">Solicitar saque</h3>
              <button onClick={() => setDialogAberto(false)} aria-label="Fechar" className="grid h-8 w-8 place-items-center rounded-lg text-white/40 hover:bg-white/[0.06] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/40">Valor</label>
                <input
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="0,00"
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/25 focus:border-[#ff8a3d]/50 focus:outline-none"
                />
                <p className="mt-1 text-[11.5px] text-white/35">Disponível: {brl(afiliado.saldoDisponivelCents)} · Mínimo: {brl(afiliado.withdrawalMinCents)}</p>
              </div>
              <div>
                <label className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/40">Chave PIX</label>
                <input
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  placeholder="CPF, e-mail, telefone ou aleatória"
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/25 focus:border-[#ff8a3d]/50 focus:outline-none"
                />
              </div>
              <button
                onClick={() => solicitar.mutate()}
                disabled={solicitar.isPending || !valor.trim() || !chavePix.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand py-3 text-[13.5px] font-semibold text-primary-foreground shadow-soft transition-shadow hover:shadow-elevated disabled:cursor-not-allowed disabled:opacity-40"
              >
                {solicitar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
