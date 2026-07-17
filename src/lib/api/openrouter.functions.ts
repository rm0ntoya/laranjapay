import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

export const listAiModelsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => {
    try {
      const { fetchOpenRouterCatalog } = await import("@/lib/openrouter/catalog");
      const authors = await fetchOpenRouterCatalog();
      return { authors, error: null as string | null };
    } catch {
      return {
        authors: [],
        error: "Não foi possível carregar o catálogo de modelos agora, tente novamente.",
      };
    }
  });

export const validateOpenRouterKeyFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ apiKey: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { validateApiKey } = await import("@/lib/openrouter/client");
    return { valid: await validateApiKey(data.apiKey) };
  });
