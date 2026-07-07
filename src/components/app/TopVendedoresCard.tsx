import { useQuery } from "@tanstack/react-query";
import { listarVendedoresDestaquePublicoFn } from "@/lib/api/vendedores-destaque-public.functions";

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

export function TopVendedoresCard() {
  const { data: vendedores = [] } = useQuery({
    queryKey: ["vendedores-destaque-publico"],
    queryFn: () => listarVendedoresDestaquePublicoFn(),
  });

  if (vendedores.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-3 px-1 text-base font-semibold text-foreground">Top Vendedores</h2>
      <div className="space-y-2">
        {vendedores.map((v, i) => (
          <div key={v.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
            <span className="w-6 text-center text-sm font-bold tabular-nums text-muted-foreground">{i + 1}º</span>
            {v.avatarAssetId ? (
              <img src={`/api/link-asset/${v.avatarAssetId}`} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-brand text-xs font-bold text-primary-foreground">
                {v.nomeExibicao[0]?.toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{v.nomeExibicao}</p>
              <p className="truncate text-xs text-muted-foreground">{v.usernameExibicao}</p>
            </div>
            <p className="shrink-0 text-sm font-bold tabular-nums text-foreground">{brl(v.valorAtualCents)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
