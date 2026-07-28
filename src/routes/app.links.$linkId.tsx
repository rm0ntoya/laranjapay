import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MousePointerClick, Users, Globe2, MapPin, ShoppingCart, CheckCircle2 } from "lucide-react";
import { LinkEditor } from "@/components/app/LinkEditor";
import { getLinkFn, resumoCliquesLinkFn, funilLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import type { ChargeWalletId } from "@/components/app/links/wizard/types";

export const Route = createFileRoute("/app/links/$linkId")({
  head: () => ({ meta: [{ title: "Editar link — LaranjaPay" }] }),
  component: EditarLink,
});

/** Emoji de bandeira a partir do código de país ISO (ex.: "BR") — mesmo truque
 *  usado no backend (Regional Indicator Symbols), sem depender de imagem. */
function flagEmoji(countryCode: string | null): string {
  if (!countryCode || countryCode.length !== 2) return "🏳️";
  const codePoints = countryCode.toUpperCase().split("").map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

/** Bandeira circular do estado (repositório pierrelapalu/icones-bandeiras-br-uf,
 *  dist/circle/png-800) — mesmo mapeamento UF->arquivo usado no backend. */
const UF_FLAG_FILE: Record<string, string> = {
  AC: "02-acre-circle@4x.png", AL: "03-alagoas-circle@4x.png", AP: "04-amapa-circle@4x.png",
  AM: "05-amazonas-circle@4x.png", BA: "06-bahia-circle@4x.png", CE: "07-ceara-circle@4x.png",
  DF: "08-distrito-federal-circle@4x.png", ES: "09-espirito-santo-circle@4x.png", GO: "10-goias-circle@4x.png",
  MA: "11-maranhao-circle@4x.png", MT: "12-mato-grosso-circle@4x.png", MS: "13-mato-grosso-do-sul-circle@4x.png",
  MG: "14-minas-gerais-circle@4x.png", PA: "15-para-circle@4x.png", PB: "16-paraiba-circle@4x.png",
  PR: "17-parana-circle@4x.png", PE: "18-pernambuco-circle@4x.png", PI: "19-piaui-circle@4x.png",
  RJ: "20-rio-de-janeiro-circle@4x.png", RN: "21-rio-grande-do-norte-circle@4x.png", RS: "22-rio-grande-do-sul-circle@4x.png",
  RO: "23-rondonia-circle@4x.png", RR: "24-roraima-circle@4x.png", SC: "25-santa-catarina-circle@4x.png",
  SP: "26-sao-paulo-circle@4x.png", SE: "27-sergipe-circle@4x.png", TO: "28-tocantins-circle@4x.png",
};
const FLAG_BASE_URL = "https://raw.githubusercontent.com/pierrelapalu/icones-bandeiras-br-uf/master/dist/circle/png-800/";
function ufFlagUrl(ufCode: string | null): string | null {
  if (!ufCode) return null;
  const file = UF_FLAG_FILE[ufCode.toUpperCase()];
  return file ? `${FLAG_BASE_URL}${file}` : null;
}

/** Ícone de origem: bandeira do estado (imagem) quando temos UF (BR); senão
 *  cai pro emoji de bandeira do país. */
function OrigemFlag({ countryCode, regionCode, size = 18 }: { countryCode: string | null; regionCode?: string | null; size?: number }) {
  const uf = ufFlagUrl(regionCode ?? null);
  if (uf) {
    return (
      <img
        src={uf}
        alt={regionCode ?? ""}
        width={size}
        height={size}
        className="inline-block shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return <span className="leading-none" style={{ fontSize: size * 0.85 }}>{flagEmoji(countryCode)}</span>;
}

function formatQuando(iso: string | Date): string {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function CliquesLink({ linkId }: { linkId: string }) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["link-cliques", linkId],
    queryFn: () => resumoCliquesLinkFn({ data: { linkId } }),
    retry: false,
  });

  return (
    <div className="mt-6 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2">
        <MousePointerClick className="h-4 w-4 text-[#ff8a3d]" />
        <h3 className="text-sm font-semibold text-white">Cliques no link</h3>
      </div>

      {isLoading && <p className="text-[13px] text-white/40">Carregando…</p>}

      {isError && (
        <p className="text-[13px] text-red-400">
          Não foi possível carregar os cliques: {(error as { message?: string })?.message ?? "erro desconhecido"}
        </p>
      )}

      {data && (
        <>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <MousePointerClick className="h-3 w-3" /> Total de cliques
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.total}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <Users className="h-3 w-3" /> Visitantes únicos
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.visitantesUnicos}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <Globe2 className="h-3 w-3" /> Países
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.porPais.length}</p>
        </div>
      </div>

      {data.porPais.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Cliques por país</p>
          <div className="flex flex-wrap gap-2">
            {data.porPais.map((p) => (
              <span
                key={p.countryCode ?? "desconhecido"}
                className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[13px] text-white/80"
              >
                <OrigemFlag countryCode={p.countryCode} size={16} />
                {p.country ?? "Desconhecido"}
                <span className="font-mono text-[11px] text-white/40">{p.total}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {data.porEstado.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <MapPin className="h-3 w-3" /> Cliques por estado (Brasil)
          </p>
          <div className="flex flex-wrap gap-2">
            {data.porEstado.map((p) => (
              <span
                key={p.regionCode ?? "desconhecido"}
                className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[13px] text-white/80"
              >
                <OrigemFlag countryCode="BR" regionCode={p.regionCode} size={16} />
                {p.regionName ?? p.regionCode ?? "Desconhecido"}
                <span className="font-mono text-[11px] text-white/40">{p.total}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {data.recentes.length > 0 ? (
        <div className="mt-5">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Cliques recentes</p>
          <div className="divide-y divide-white/[0.05]">
            {data.recentes.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-2.5">
                <OrigemFlag countryCode={c.countryCode} regionCode={c.regionCode} size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-white/80">
                    {c.regionName ? `${c.regionName}, ${c.country ?? "Brasil"}` : c.country ?? "Origem desconhecida"}
                  </p>
                  <p className="truncate text-[11.5px] text-white/40">{formatQuando(c.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-5 text-[13px] text-white/40">Nenhum clique registrado ainda.</p>
      )}
        </>
      )}
    </div>
  );
}

function formatBRL(cents: number): string {
  return centsToReais(cents).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function FunilLink({ linkId, planosCount }: { linkId: string; planosCount: number }) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["link-funil", linkId],
    queryFn: () => funilLinkFn({ data: { linkId } }),
    retry: false,
  });

  return (
    <div className="mt-6 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2">
        <ShoppingCart className="h-4 w-4 text-[#ff8a3d]" />
        <h3 className="text-sm font-semibold text-white">Funil de conversão</h3>
      </div>

      {isLoading && <p className="text-[13px] text-white/40">Carregando…</p>}

      {isError && (
        <p className="text-[13px] text-red-400">
          Não foi possível carregar o funil: {(error as { message?: string })?.message ?? "erro desconhecido"}
        </p>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <MousePointerClick className="h-3 w-3" /> Cliques
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.cliques}</p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <ShoppingCart className="h-3 w-3" /> Checkouts iniciados
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.checkoutsIniciados}</p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <CheckCircle2 className="h-3 w-3" /> Pagos
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-white">{data.pagos}</p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {[
              { label: "Cliques", value: data.cliques },
              { label: "Checkouts iniciados", value: data.checkoutsIniciados },
              { label: "Pagos", value: data.pagos },
            ].map((etapa) => {
              const max = Math.max(data.cliques, 1);
              const pct = Math.min(100, Math.round((etapa.value / max) * 100));
              return (
                <div key={etapa.label}>
                  <div className="mb-1 flex items-center justify-between text-[11.5px] text-white/50">
                    <span>{etapa.label}</span>
                    <span className="tabular-nums">{etapa.value}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {planosCount > 1 && (
            <div className="mt-5">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Receita por plano</p>
              {data.receitaPorPlano.length > 0 ? (
                <div className="divide-y divide-white/[0.05]">
                  {data.receitaPorPlano.map((p) => (
                    <div key={p.planId} className="flex items-center justify-between py-2.5">
                      <p className="truncate text-[13px] text-white/80">{p.planoNome ?? "Sem nome"}</p>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-white/40">{p.pagamentos} pgto{p.pagamentos === 1 ? "" : "s"}</span>
                        <span className="text-[13px] font-semibold tabular-nums text-white">{formatBRL(p.receitaCents)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-white/40">Nenhum pagamento registrado ainda.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function EditarLink() {
  const { linkId } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: ["payment-link", linkId], queryFn: () => getLinkFn({ data: { id: linkId } }) });
  if (isLoading) return <p className="text-sm text-white/50">Carregando...</p>;
  if (!data) return <p className="text-sm text-white/50">Link não encontrado.</p>;
  const { link, planos } = data;

  // Defesa em profundidade: `listarLinks` já exclui links de revenda Lovable da lista
  // (eles não deveriam nem chegar em `/app/links`), mas alguém pode acessar esta URL
  // diretamente. O wizard genérico não conhece `deliveryType: 'lovable_account'` nem
  // `lovableAccessDays` — deixar renderizar quebraria o typecheck e, se salvo, apagaria
  // a validade vendida. Esses links só são editáveis em /app/lovable.
  const isLovable = planos.some((p) => p.deliveryType === "lovable_account");
  if (isLovable) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <p className="text-sm text-white/70">
          Este é um link de revenda Lovable. Gerencie-o em{" "}
          <Link to="/app/lovable" className="font-medium text-[#ff8a3d] underline underline-offset-2">
            /app/lovable
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <>
      <LinkEditor
        linkId={link.id}
        slug={link.slug}
        initial={{
          title: link.title,
          description: link.description ?? "",
          checkoutTemplate: link.checkoutTemplate ?? "simples",
          chargeType: planos.length > 1 ? "multi_plan" : "single",
          planCount: planos.length,
          planos: planos.map((p) => ({
            name: p.name,
            priceMode: p.priceMode,
            amountReais: p.amountCents ? String(centsToReais(p.amountCents)) : "",
            minReais: p.minAmountCents ? String(centsToReais(p.minAmountCents)) : "",
            maxReais: p.maxAmountCents ? String(centsToReais(p.maxAmountCents)) : "",
            // Nunca é 'lovable_account' aqui: o early-return acima já saiu antes de montar
            // este objeto se algum plano fosse de revenda Lovable. O ternário só existe
            // pra estreitar o tipo pra `WizardPlano` (que desconhece esse deliveryType).
            deliveryType: p.deliveryType === "lovable_account" ? "none" : p.deliveryType,
            deliveryContent: p.deliveryContent ?? "",
            deliveryEmailSubject: p.deliveryEmailSubject ?? "",
            deliveryEmailBody: p.deliveryEmailBody ?? "",
          })),
          feeMode: link.feeMode,
          wallet: link.wallet as ChargeWalletId,
          acceptsBoleto: link.acceptsBoleto ?? false,
          acceptsCard: link.acceptsCard ?? false,
          maxInstallments: link.maxInstallments ?? 1,
          maxInstallmentsNoInterest: link.maxInstallmentsNoInterest ?? 1,
          bannerImageUrl: link.bannerImageUrl,
          avatarImageUrl: link.avatarImageUrl,
          previewImageUrls: link.previewImageUrlsJson ? JSON.parse(link.previewImageUrlsJson) as string[] : [],
          checkoutTheme: (link.checkoutTheme as "dark" | "light") ?? "dark",
          vitrineDisplayName: link.vitrineDisplayName ?? "",
          vitrineRatingLabel: link.vitrineRatingLabel ?? "",
          vitrineContentLabel: link.vitrineContentLabel ?? "",
          primaryColor: link.primaryColor,
          accentColor: link.accentColor,
          nameFieldMode: link.nameFieldMode,
          emailFieldMode: link.emailFieldMode,
          cpfFieldMode: link.cpfFieldMode,
          expiresAt: link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 10) : "",
          maxUses: link.maxUses != null ? String(link.maxUses) : "",
        }}
      />
      <CliquesLink linkId={linkId} />
      <FunilLink linkId={linkId} planosCount={planos.length} />
    </>
  );
}
