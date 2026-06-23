import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Gift, Wallet, Percent, Copy, Check, Loader2, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { getMeuAfiliadoFn, listarMinhasComissoesFn, listarMeusSaquesFn, listarMinhasTransacoesDemoFn, solicitarSaqueFn } from "@/lib/api/affiliate.functions";
import { centsToReais, reaisToCents } from "@/adapters/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/app/afiliados")({
  head: () => ({ meta: [{ title: "Afiliados — LaranjaPay" }] }),
  component: AfiliadosPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

const COMMISSION_STATUS_LABEL: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "neutral" }> = {
  pendente: { label: "Pendente", variant: "neutral" },
  disponivel: { label: "Disponível", variant: "success" },
  paga: { label: "Paga", variant: "success" },
  cancelada: { label: "Cancelada", variant: "destructive" },
  bloqueada: { label: "Bloqueada", variant: "destructive" },
  em_analise: { label: "Em análise", variant: "warning" },
};

const WITHDRAWAL_STATUS_LABEL: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "neutral" }> = {
  solicitado: { label: "Solicitado", variant: "warning" },
  aprovado: { label: "Aprovado", variant: "neutral" },
  pago: { label: "Pago", variant: "success" },
  recusado: { label: "Recusado", variant: "destructive" },
};

function AfiliadosPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [amount, setAmount] = useState("");
  const [pixKey, setPixKey] = useState("");
  const [modoExibicao, setModoExibicao] = useState<"padrao" | "alternativo">("padrao");

  const { data: afiliado, isLoading } = useQuery({ queryKey: ["meu-afiliado"], queryFn: () => getMeuAfiliadoFn() });
  const { data: comissoes = [] } = useQuery({ queryKey: ["minhas-comissoes"], queryFn: () => listarMinhasComissoesFn() });
  const { data: saques = [] } = useQuery({ queryKey: ["meus-saques"], queryFn: () => listarMeusSaquesFn() });
  const { data: transacoesDemo = [] } = useQuery({
    queryKey: ["minhas-transacoes-demo"],
    queryFn: () => listarMinhasTransacoesDemoFn(),
    enabled: !!afiliado?.canWithdrawDemoBalance,
  });

  const alternativo = modoExibicao === "alternativo";

  const solicitar = useMutation({
    mutationFn: () => solicitarSaqueFn({ data: { amountCents: reaisToCents(Number(amount.replace(",", "."))), pixKey: pixKey.trim() } }),
    onSuccess: () => {
      toast.success("Saque solicitado! Aguarde a aprovação.");
      setOpen(false);
      setAmount("");
      setPixKey("");
      qc.invalidateQueries({ queryKey: ["meu-afiliado"] });
      qc.invalidateQueries({ queryKey: ["meus-saques"] });
      qc.invalidateQueries({ queryKey: ["minhas-comissoes"] });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao solicitar saque."),
  });

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = afiliado ? `${origin}/r/${afiliado.code}` : "";

  const copy = () => {
    navigator.clipboard?.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Indique a LaranjaPay e ganhe comissão sobre as transações dos seus indicados.</p>
        <div className="flex items-center gap-2">
          {afiliado.canWithdrawDemoBalance && (
            <button
              onClick={() => setModoExibicao((m) => (m === "padrao" ? "alternativo" : "padrao"))}
              aria-label="Alternar visualização"
              title="Alternar visualização"
              className="grid h-9 w-9 place-items-center rounded-xl text-muted-foreground/50 transition-colors hover:bg-muted hover:text-muted-foreground"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          )}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="brand" disabled={alternativo || afiliado.saldoDisponivelCents < afiliado.withdrawalMinCents}>
              <Wallet className="h-4 w-4" /> Solicitar saque
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Solicitar saque</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <Field label="Valor" hint={`Disponível: ${brl(afiliado.saldoDisponivelCents)} · Mínimo: ${brl(afiliado.withdrawalMinCents)}`}>
                <Input inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label="Chave PIX">
                <Input placeholder="CPF, e-mail, telefone ou aleatória" value={pixKey} onChange={(e) => setPixKey(e.target.value)} />
              </Field>
            </div>
            <DialogFooter>
              <Button
                variant="brand"
                disabled={solicitar.isPending || !amount.trim() || !pixKey.trim()}
                onClick={() => solicitar.mutate()}
              >
                {solicitar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Saldo disponível" value={brl(alternativo ? afiliado.demoBalanceCents : afiliado.saldoDisponivelCents)} icon={Wallet} />
        <StatCard label="Comissão" value={`${(afiliado.commissionRateBps / 100).toFixed(2)}%`} icon={Percent} />
        <StatCard
          label="Indicações"
          value={String(alternativo ? transacoesDemo.filter((t) => t.type === "entrada").length : comissoes.length)}
          icon={Gift}
        />
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Seu link de indicação</p>
        <div className="mt-2 flex items-center gap-2">
          <Input readOnly value={link} className="font-mono text-xs" />
          <Button variant="outline" size="icon" onClick={copy} aria-label="Copiar link">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Código: <span className="font-mono">{afiliado.code}</span></p>
      </div>

      {alternativo ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-foreground">Extrato</p>
          {transacoesDemo.length === 0 ? (
            <EmptyState icon={Wallet} title="Nenhuma movimentação ainda" description="As movimentações aparecem aqui." />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-muted-foreground">
                  <tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3 text-right">Valor</th></tr>
                </thead>
                <tbody>
                  {transacoesDemo.map((t) => (
                    <tr key={t.id} className="border-b border-border/50">
                      <td className="p-3 text-muted-foreground">{new Date(t.createdAt).toLocaleString("pt-BR")}</td>
                      <td className="p-3">{t.description}</td>
                      <td className={`p-3 text-right font-medium ${t.type === "saida" ? "text-destructive" : "text-emerald-600"}`}>
                        {t.type === "saida" ? "-" : "+"}{brl(t.amountCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <p className="text-sm font-semibold text-foreground">Comissões</p>
            {comissoes.length === 0 ? (
              <EmptyState icon={Gift} title="Nenhuma comissão ainda" description="Compartilhe seu link para começar a ganhar." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr><th className="p-3">Data</th><th className="p-3">Valor da transação</th><th className="p-3 text-right">Comissão</th><th className="p-3">Status</th></tr>
                  </thead>
                  <tbody>
                    {comissoes.map((c) => {
                      const s = COMMISSION_STATUS_LABEL[c.status] ?? { label: c.status, variant: "neutral" as const };
                      return (
                        <tr key={c.id} className="border-b border-border/50">
                          <td className="p-3 text-muted-foreground">{new Date(c.createdAt).toLocaleDateString("pt-BR")}</td>
                          <td className="p-3">{brl(c.transactionAmountCents)}</td>
                          <td className="p-3 text-right font-medium">{brl(c.commissionCents)}</td>
                          <td className="p-3"><Badge variant={s.variant}>{s.label}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-foreground">Histórico de saques</p>
            {saques.length === 0 ? (
              <EmptyState icon={Wallet} title="Nenhum saque ainda" description="Solicite seu primeiro saque quando tiver saldo disponível." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr><th className="p-3">Data</th><th className="p-3 text-right">Valor</th><th className="p-3">Chave PIX</th><th className="p-3">Status</th></tr>
                  </thead>
                  <tbody>
                    {saques.map((s) => {
                      const st = WITHDRAWAL_STATUS_LABEL[s.status] ?? { label: s.status, variant: "neutral" as const };
                      return (
                        <tr key={s.id} className="border-b border-border/50">
                          <td className="p-3 text-muted-foreground">{new Date(s.createdAt).toLocaleDateString("pt-BR")}</td>
                          <td className="p-3 text-right font-medium">{brl(s.amountCents)}</td>
                          <td className="p-3 font-mono text-xs">{s.pixKey}</td>
                          <td className="p-3"><Badge variant={st.variant}>{st.label}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
