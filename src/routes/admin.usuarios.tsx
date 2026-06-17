import { createFileRoute, Outlet } from '@tanstack/react-router';

// Rota-layout de /admin/usuarios: a lista vive em admin.usuarios.index.tsx e o
// detalhe em admin.usuarios.$userId.tsx. Sem este <Outlet/> os filhos não aparecem
// (clicar "Abrir" mudava a URL mas nada renderizava).
export const Route = createFileRoute('/admin/usuarios')({
  component: () => <Outlet />,
});
