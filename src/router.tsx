import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Chunk JS com hash no nome some do servidor a cada novo deploy. Se a aba
// ficou aberta desde antes do deploy, o próximo carregamento de rota (lazy
// import) falha com 404 -- Vite emite "vite:preloadError" nesse caso.
// Recarrega a página uma única vez (guardado por sessionStorage) para pegar
// os assets da versão atual, em vez de deixar o usuário preso numa tela de
// erro/404 transitória.
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", () => {
    const key = "lp-chunk-reload";
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    window.location.reload();
  });
}

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
