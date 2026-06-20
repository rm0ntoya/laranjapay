import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Link2,
  Eye,
  EyeOff,
  ChevronRight,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Check,
  Wallet,
  Percent,
  TrendingUp,
  ArrowLeftRight,
} from "lucide-react";
import {
  formatBRL,
  formatDateLong,
  saldosMoeda,
} from "@/lib/mock-data";

type PassoIcon = "doc" | "pin" | "2fa";
interface PassoOnboarding {
  id: string;
  titulo: string;
  descricao: string;
  icon: PassoIcon;
  concluido: boolean;
}

// Passos reais derivados do status do usuário (KYC + PIN), não mais mock.
function buildOnboardingSteps(kycStatus: string, hasPin: boolean): PassoOnboarding[] {
  return [
    { id: "doc", titulo: "Enviar documentos", descricao: "Validação de identidade (KYC).", icon: "doc", concluido: kycStatus === "approved" },
    { id: "pin", titulo: "Configurar PIN de transações", descricao: "Senha de 6 dígitos para confirmar envios.", icon: "pin", concluido: hasPin },
    { id: "2fa", titulo: "Ativar autenticação 2FA", descricao: "Camada extra de segurança no login.", icon: "2fa", concluido: false },
  ];
}
import { EmBreveOverlay } from "@/components/common/EmBreveOverlay";
import { TransactionRow } from "@/components/app/TransactionRow";
import { useTransfer } from "@/components/app/TransferModals";
import { PrimeirosPassos } from "@/components/app/PrimeirosPassos";
import { getDashboardFn } from "@/lib/api/dashboard.functions";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Início — LaranjaPay" }] }),
  loader: () => getDashboardFn(),
  component: Dashboard,
});

const stepIcons = { doc: Fingerprint, pin: KeyRound, "2fa": ShieldCheck } as const;
const statIcons = { receivable: Wallet, ticket: Percent, daily: TrendingUp, count: ArrowLeftRight } as const;

function Dashboard() {
  const { user, dashboardStats, reportData, transacoes } = Route.useLoaderData();
  const [hidden, setHidden] = useState(false);
  const [hoje, setHoje] = useState("");
  const { openSend, openReceive } = useTransfer();
  const recent = transacoes.slice(0, 5);
  const onboardingSteps = buildOnboardingSteps(user.kycStatus, user.hasPin);
  const pendingSteps = onboardingSteps.filter((s) => !s.concluido).length;

  useEffect(() => {
    setHoje(formatDateLong(new Date().toISOString()));
  }, []);

  const quickActions = [
    { onClick: openReceive, label: "Receber", icon: ArrowDownLeft, tint: "bg-success/15 text-success" },
    { onClick: openSend, label: "Enviar", icon: ArrowUpRight, tint: "bg-gradient-brand text-primary-foreground" },
    { to: "/app/links", label: "Criar link", icon: Link2, tint: "bg-lp-orange-light/20 text-lp-orange-deep" },
    { to: "/app/extrato", label: "Extrato", icon: Receipt, tint: "bg-lp-orange/15 text-lp-orange-deep" },
  ] as const;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xl font-bold text-foreground">Olá, {user.primeiroNome}</p>
        <p className="text-sm text-muted-foreground">{hoje}</p>
      </div>

      <PrimeirosPassos />

      {/* Onboarding "Primeiros passos" */}
      {pendingSteps > 0 && (
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-soft">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-lp-orange-light/10 blur-3xl" />
          <div className="relative">
            <h2 className="text-base font-bold text-foreground">Primeiros passos</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Conclua seu perfil para liberar todos os recursos. Seu progresso fica salvo.
            </p>
            <div className="mt-4 space-y-2.5">
              {onboardingSteps.map((s) => {
                const Icon = stepIcons[s.icon];
                const step = (
                  <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{s.titulo}</p>
                      <p className="truncate text-xs text-muted-foreground">{s.descricao}</p>
                    </div>
                    {s.concluido ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
                        <Check className="h-3.5 w-3.5" /> Concluído
                      </span>
                    ) : (
                      <Link
                        to="/app/config/seguranca"
                        className="rounded-full bg-gradient-brand px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
                      >
                        Configurar
                      </Link>
                    )}
                  </div>
                );
                return (
                  <div key={s.id}>
                    {s.icon === "2fa" ? <EmBreveOverlay>{step}</EmBreveOverlay> : step}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* Balance card */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-brand p-6 text-primary-foreground shadow-glow-mint">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary-foreground/10 blur-2xl" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <p className="text-sm text-primary-foreground/80">Saldo disponível</p>
              <button
                onClick={() => setHidden((v) => !v)}
                aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"}
                className="grid h-9 w-9 place-items-center rounded-full bg-primary-foreground/15 text-primary-foreground transition-colors hover:bg-primary-foreground/25"
              >
                {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-4xl font-bold tabular-nums">
              {hidden ? "R$ ••••••" : formatBRL(user.saldo)}
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-primary-foreground/90">
                <ArrowDownLeft className="h-4 w-4" /> Entradas:{" "}
                <span className="font-semibold tabular-nums">{hidden ? "•••" : formatBRL(user.entradasMes)}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-primary-foreground/90">
                <ArrowUpRight className="h-4 w-4" /> Saídas:{" "}
                <span className="font-semibold tabular-nums">{hidden ? "•••" : formatBRL(user.saidasMes)}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-2 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            const cardCls =
              "flex flex-col items-start justify-between gap-6 rounded-2xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-soft";
            const inner = (
              <>
                <span className={`grid h-11 w-11 place-items-center rounded-xl ${action.tint}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-foreground">{action.label}</span>
              </>
            );
            return "to" in action ? (
              <Link key={action.label} to={action.to} className={cardCls}>
                {inner}
              </Link>
            ) : (
              <button key={action.label} onClick={action.onClick} className={cardCls}>
                {inner}
              </button>
            );
          })}
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboardStats.map((s) => {
          const Icon = statIcons[s.icon];
          return (
            <div key={s.label} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-foreground">{s.valor}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{s.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Daily flow */}
        <DailyFlow reportData={reportData} />

        {/* Currency balances */}
        <EmBreveOverlay className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="text-base font-semibold text-foreground">Saldos por moeda</h2>
            <span className="text-xs text-muted-foreground">Maior saldo</span>
          </div>
          <ul className="space-y-3">
            {saldosMoeda.map((m) => (
              <li key={m.sigla} className="flex items-center gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${m.cor}`}>
                  {m.sigla.slice(0, 3)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{m.nome}</p>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{m.valor}</p>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-gradient-brand" style={{ width: `${m.pct}%` }} />
                  </div>
                </div>
                <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">
                  {m.pct}%
                </span>
              </li>
            ))}
          </ul>
        </EmBreveOverlay>
      </div>

      {/* Recent activity */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-base font-semibold text-foreground">Atividade recente</h2>
          <Link to="/app/extrato" className="text-sm font-medium text-lp-orange hover:underline">
            Ver tudo
          </Link>
        </div>
        <div className="divide-y divide-border/70">
          {recent.map((tx) => (
            <TransactionRow key={tx.id} tx={tx} />
          ))}
        </div>
      </div>
    </div>
  );
}

function DailyFlow({ reportData }: { reportData: { dia: string; entradas: number; saidas: number }[] }) {
  const max = Math.max(...reportData.flatMap((d) => [d.entradas, d.saidas]), 1);
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 className="text-base font-semibold text-foreground">Fluxo financeiro diário</h2>
        <span className="text-xs text-muted-foreground">Últimos 7 dias</span>
      </div>
      <p className="px-1 text-xs text-muted-foreground">Entradas e saídas no período.</p>

      <div className="mt-4 flex h-40 items-end justify-between gap-2">
        {reportData.map((d) => (
          <div key={d.dia} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex h-32 w-full items-end justify-center gap-1">
              <div
                className="w-1/2 rounded-t bg-gradient-brand transition-all"
                style={{ height: `${Math.max((d.entradas / max) * 100, 3)}%` }}
                title={`Entradas: ${formatBRL(d.entradas)}`}
              />
              <div
                className="w-1/2 rounded-t bg-lp-orange/40 transition-all"
                style={{ height: `${Math.max((d.saidas / max) * 100, 3)}%` }}
                title={`Saídas: ${formatBRL(d.saidas)}`}
              />
            </div>
            <span className="text-[10px] text-muted-foreground">{d.dia.slice(0, 2)}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-center gap-5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <span className="h-2.5 w-2.5 rounded-sm bg-gradient-brand" /> Entradas
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <span className="h-2.5 w-2.5 rounded-sm bg-lp-orange/40" /> Saídas
        </span>
      </div>
    </div>
  );
}
