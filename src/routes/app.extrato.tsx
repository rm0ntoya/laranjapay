import { createFileRoute, Outlet } from "@tanstack/react-router";

// Rota-layout de /app/extrato: só renderiza o filho (index = lista, $id = detalhe).
// Sem este <Outlet/> a rota filha (/app/extrato/$id) não aparece — mesmo padrão de app.links.tsx.
export const Route = createFileRoute("/app/extrato")({
  component: () => <Outlet />,
});
