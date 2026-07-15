import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MousePointerClick, Users, Globe2 } from "lucide-react";
import { LinkEditor } from "@/components/app/LinkEditor";
import { getLinkFn, resumoCliquesLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import type { WalletId } from "@/lib/payments/types";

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
                <span className="text-base leading-none">{flagEmoji(p.countryCode)}</span>
                {p.country ?? "Desconhecido"}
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
                <span className="text-lg leading-none">{flagEmoji(c.countryCode)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-white/80">{c.country ?? "Origem desconhecida"}</p>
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

function EditarLink() {
  const { linkId } = Route.useParams();
  const { data: link, isLoading } = useQuery({ queryKey: ["payment-link", linkId], queryFn: () => getLinkFn({ data: { id: linkId } }) });
  if (isLoading) return <p className="text-sm text-white/50">Carregando...</p>;
  if (!link) return <p className="text-sm text-white/50">Link não encontrado.</p>;
  return (
    <>
      <LinkEditor
      mode="editar"
      initial={{
        id: link.id,
        slug: link.slug,
        title: link.title,
        description: link.description ?? "",
        priceMode: link.priceMode,
        offerId: link.offerId,
        amountReais: link.amountCents ? String(centsToReais(link.amountCents)) : "",
        minReais: link.minAmountCents ? String(centsToReais(link.minAmountCents)) : "",
        maxReais: link.maxAmountCents ? String(centsToReais(link.maxAmountCents)) : "",
        feeMode: link.feeMode,
        wallet: link.wallet as WalletId,
        acceptsBoleto: link.acceptsBoleto ?? false,
        acceptsCard: link.acceptsCard ?? false,
        maxInstallments: link.maxInstallments ?? 1,
        maxInstallmentsNoInterest: link.maxInstallmentsNoInterest ?? 1,
        bannerAssetId: link.bannerAssetId,
        primaryColor: link.primaryColor,
        accentColor: link.accentColor,
        nameFieldMode: link.nameFieldMode,
        emailFieldMode: link.emailFieldMode,
        cpfFieldMode: link.cpfFieldMode,
        expiresAt: link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 10) : "",
        maxUses: link.maxUses != null ? String(link.maxUses) : "",
        checkoutTemplate: link.checkoutTemplate ?? "simples",
        creatorPacksJson: link.creatorPacksJson,
        previewAssetIdsJson: link.previewAssetIdsJson,
        hasDelivery: link.hasDelivery ?? false,
        deliveryContent: link.deliveryContent,
        deliveryEmailSubject: link.deliveryEmailSubject,
        deliveryEmailBody: link.deliveryEmailBody,
      }}
      />
      <CliquesLink linkId={linkId} />
    </>
  );
}
