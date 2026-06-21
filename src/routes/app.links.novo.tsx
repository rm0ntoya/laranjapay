import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { LinkEditor } from "@/components/app/LinkEditor";

export const Route = createFileRoute("/app/links/novo")({
  head: () => ({ meta: [{ title: "Novo link — LaranjaPay" }] }),
  validateSearch: z.object({ offerId: z.string().uuid().optional() }),
  component: NovoLink,
});

function NovoLink() {
  const { offerId } = Route.useSearch();
  return <LinkEditor mode="novo" initial={offerId ? { priceMode: "offer", offerId } : {}} />;
}
