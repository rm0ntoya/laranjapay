import { createFileRoute, Outlet } from "@tanstack/react-router";

// Rota-layout de /app/links: só renderiza o filho (index = lista, novo/$linkId = editor).
// Sem este <Outlet/> as rotas filhas (/app/links/novo, /app/links/$linkId) não aparecem.
export const Route = createFileRoute("/app/links")({
  component: () => <Outlet />,
});
