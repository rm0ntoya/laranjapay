import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LinkEditor } from "@/components/app/LinkEditor";
import { getLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import type { WalletId } from "@/lib/payments/types";

export const Route = createFileRoute("/app/links/$linkId")({
  head: () => ({ meta: [{ title: "Editar link — LaranjaPay" }] }),
  component: EditarLink,
});

function EditarLink() {
  const { linkId } = Route.useParams();
  const { data: link, isLoading } = useQuery({ queryKey: ["payment-link", linkId], queryFn: () => getLinkFn({ data: { id: linkId } }) });
  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (!link) return <p className="text-sm text-muted-foreground">Link não encontrado.</p>;
  return (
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
  );
}
