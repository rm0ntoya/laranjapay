import {
  Bot,
  MessageCircle,
  Package,
  TrendingUp,
  TrendingDown,
  PlusCircle,
  Box,
  QrCode,
  Repeat,
  Trophy,
  BarChart3,
  MousePointerClick,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type FunnelTabKey =
  | "bots"
  | "welcome"
  | "plans"
  | "upsell"
  | "downsell"
  | "orderBump"
  | "packs"
  | "payment"
  | "subscription"
  | "ranking"
  | "aiMode"
  | "conversions"
  | "buttons";
const TABS: { key: FunnelTabKey; label: string; icon: LucideIcon }[] = [
  { key: "bots", label: "Bots", icon: Bot },
  { key: "welcome", label: "Boas-vindas", icon: MessageCircle },
  { key: "plans", label: "Planos", icon: Package },
  { key: "upsell", label: "Upsell", icon: TrendingUp },
  { key: "downsell", label: "Downsell", icon: TrendingDown },
  { key: "orderBump", label: "Order Bump", icon: PlusCircle },
  { key: "packs", label: "Packs", icon: Box },
  { key: "payment", label: "Pagamentos", icon: QrCode },
  { key: "subscription", label: "Assinatura", icon: Repeat },
  { key: "ranking", label: "Top Assinantes", icon: Trophy },
  { key: "aiMode", label: "Modo IA", icon: Sparkles },
  { key: "conversions", label: "Conversões", icon: BarChart3 },
  { key: "buttons", label: "Botões", icon: MousePointerClick },
];
export function FunnelTabs({
  active,
  onChange,
}: {
  active: FunnelTabKey;
  onChange: (k: FunnelTabKey) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 overflow-x-auto rounded-xl border border-white/[0.08] bg-black/40 p-1">
      {TABS.map((t) => {
        const Icon = t.icon;
        const isActive = active === t.key;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-gradient-brand text-primary-foreground shadow-soft"
                : "text-white/50 hover:bg-white/[0.05]",
            )}
          >
            <Icon className="h-4 w-4" />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
