import { createFileRoute, Outlet } from "@tanstack/react-router";

// Rota-layout de /app/produtos: só renderiza o filho (index = lista, $id = detalhe/ofertas).
// Sem este <Outlet/> a rota filha (/app/produtos/$id) não aparece.
export const Route = createFileRoute("/app/produtos")({
  component: () => <Outlet />,
});
