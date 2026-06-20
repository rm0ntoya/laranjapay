import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { getUserIdFn } from "@/lib/api/auth.functions";

export const Route = createFileRoute("/app")({
  beforeLoad: async () => {
    const { userId } = await getUserIdFn();
    if (!userId) throw redirect({ to: "/auth" });
    // KYC/email não bloqueiam mais a entrada — viram "primeiros passos" e gate de ações.
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
