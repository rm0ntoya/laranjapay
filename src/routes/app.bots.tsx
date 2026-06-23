import { createFileRoute, Outlet } from "@tanstack/react-router";

// Rota-layout de /app/bots: só renderiza o filho (index = lista de bots).
export const Route = createFileRoute("/app/bots")({
  component: () => <Outlet />,
});
