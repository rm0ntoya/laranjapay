import { Link } from "@tanstack/react-router";
import { Repeat, Settings2 } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { maskPixKey } from "@/domain/pix";
import type { AutoWithdrawView } from "@/adapters/auto-withdraw";

function formatLastRun(iso: string | null): string {
  if (!iso) return "Nunca executado";
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffH = Math.floor(diffMs / (60 * 60 * 1000));
  if (diffH < 1) return "Última execução: agora há pouco";
  if (diffH < 24) return `Última execução: há ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `Última execução: há ${diffD}d`;
}

export function AutoWithdrawWidget({ autoWithdraw }: { autoWithdraw: AutoWithdrawView | null }) {
  if (!autoWithdraw) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
            <Repeat className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Configure seu saque automático</p>
            <p className="text-xs text-muted-foreground">Receba na sua conta bancária assim que atingir um valor.</p>
          </div>
        </div>
        <Link
          to="/app/saque-automatico"
          className="shrink-0 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
        >
          Configurar
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
            <Repeat className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Saque automático</p>
            <span
              className={
                autoWithdraw.enabled
                  ? "inline-flex items-center rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success"
                  : "inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
              }
            >
              {autoWithdraw.enabled ? "Ativo" : "Inativo"}
            </span>
          </div>
        </div>
        <Link
          to="/app/saque-automatico"
          aria-label="Configurar saque automático"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="h-4 w-4" />
        </Link>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Gatilho</dt>
          <dd className="tabular-nums text-foreground">{formatBRL(autoWithdraw.thresholdReais)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Chave PIX</dt>
          <dd className="text-foreground">{maskPixKey(autoWithdraw.pixKey, autoWithdraw.pixKeyType)}</dd>
        </div>
      </dl>
      <p className="mt-2.5 text-xs text-muted-foreground">{formatLastRun(autoWithdraw.lastRunAt)}</p>
    </div>
  );
}
