import { createFileRoute } from "@tanstack/react-router";
import { LinkEditor } from "@/components/app/LinkEditor";

export const Route = createFileRoute("/app/links/novo")({
  head: () => ({ meta: [{ title: "Novo link — LaranjaPay" }] }),
  component: () => <LinkEditor mode="novo" initial={{}} />,
});
