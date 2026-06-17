import { createFileRoute } from "@tanstack/react-router";
import AuthCard from "@/components/auth/AuthCard";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar ou criar conta — LaranjaPay" },
      {
        name: "description",
        content:
          "Acesse sua conta LaranjaPay ou crie uma nova em segundos. Transferências rápidas e seguras pelo mundo.",
      },
      { property: "og:title", content: "Entrar ou criar conta — LaranjaPay" },
      {
        property: "og:description",
        content: "Acesse sua conta LaranjaPay ou crie uma nova em segundos.",
      },
    ],
  }),
  component: AuthCard,
});
