import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

/** Catálogo simplificado por família, pro seletor em 2 passos (autor -> modelo).
 *  Não busca o catálogo completo do OpenRouter em runtime (evita expor 400+ modelos
 *  não testados) — lista curada de famílias comuns + o pool de grátis testados
 *  sempre no topo de cada família que os contém. */
const CATALOG = [
  {
    author: "Qwen", authorSlug: "qwen",
    models: [
      { slug: "qwen/qwen3-coder:free", label: "Qwen3 Coder (grátis, recomendado)", free: true },
      { slug: "qwen/qwen3-next-80b-a3b-instruct:free", label: "Qwen3 Next 80B (grátis)", free: true },
    ],
  },
  {
    author: "Google", authorSlug: "google",
    models: [{ slug: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (grátis)", free: true }],
  },
  {
    author: "Tencent", authorSlug: "tencent",
    models: [{ slug: "tencent/hy3:free", label: "HY3 (grátis)", free: true }],
  },
  {
    author: "DeepSeek", authorSlug: "deepseek",
    models: [
      { slug: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash ($0.098/M)", free: false },
      { slug: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro ($0.435/M)", free: false },
    ],
  },
  {
    author: "z-ai", authorSlug: "z-ai",
    models: [{ slug: "z-ai/glm-5.2", label: "GLM 5.2 ($0.91/M)", free: false }],
  },
] as const;

export const listAiModelsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => CATALOG);

export const validateOpenRouterKeyFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ apiKey: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { validateApiKey } = await import("@/lib/openrouter/client");
    return { valid: await validateApiKey(data.apiKey) };
  });
