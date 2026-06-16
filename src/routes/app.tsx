import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { getUserIdFn } from "@/lib/api/auth.functions";

export const Route = createFileRoute("/app")({
  beforeLoad: async () => {
    const { userId, kycStatus } = await getUserIdFn();
    if (!userId) throw redirect({ to: "/auth" });
    // Acesso ao app exige KYC aprovado. Não-aprovados vão para a verificação.
    if (kycStatus !== "approved") throw redirect({ to: "/onboarding" });
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
