import { createFileRoute, redirect } from "@tanstack/react-router";
import AuthCard from "@/components/auth/AuthCard";
import { getUserIdFn } from "@/lib/api/auth.functions";

export const Route = createFileRoute("/auth")({
  beforeLoad: async () => {
    const { userId, kycApproved } = await getUserIdFn();
    if (userId) {
      throw redirect({ to: kycApproved ? "/app" : "/onboarding" });
    }
  },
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
