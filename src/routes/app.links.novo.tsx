import { createFileRoute } from "@tanstack/react-router";
import LinkWizard from "@/components/app/links/LinkWizard";

export const Route = createFileRoute("/app/links/novo")({
  head: () => ({ meta: [{ title: "Novo link — LaranjaPay" }] }),
  component: LinkWizard,
});
