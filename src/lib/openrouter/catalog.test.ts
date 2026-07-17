import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { fetchOpenRouterCatalog, invalidateOpenRouterCatalogCache } from "./catalog";

const SAMPLE = {
  data: [
    {
      id: "qwen/qwen3-coder:free",
      name: "Qwen3 Coder (free)",
      pricing: { prompt: "0", completion: "0" },
      context_length: 128000,
      supported_parameters: ["tools", "temperature"],
    },
    {
      id: "qwen/qwen3-max",
      name: "Qwen3 Max",
      pricing: { prompt: "0.0000009", completion: "0.0000012" },
      context_length: 32000,
      supported_parameters: ["temperature"],
    },
    {
      id: "deepseek/deepseek-v4-flash",
      name: "DeepSeek V4 Flash",
      pricing: { prompt: "0.00000005", completion: "0.00000015" },
      context_length: 64000,
      supported_parameters: ["tools"],
    },
    {
      id: "openai/gpt-5",
      name: "GPT-5",
      pricing: { prompt: "0.000005", completion: "0.000015" },
      context_length: 128000,
      supported_parameters: ["tools"],
    },
    { id: "no-slash-model", name: "Ignorada", pricing: { prompt: "0", completion: "0" } },
  ],
};

describe("fetchOpenRouterCatalog", () => {
  beforeEach(() => invalidateOpenRouterCatalogCache());
  afterEach(() => {
    vi.unstubAllGlobals();
    invalidateOpenRouterCatalogCache();
  });

  it("agrupa por autor (prefixo do slug), ignorando ids sem prefixo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    const slugs = authors.map((a) => a.slug);
    expect(slugs).toContain("qwen");
    expect(slugs).toContain("deepseek");
    expect(slugs).toContain("openai");
    expect(authors.every((a) => a.models.every((m) => m.id !== "no-slash-model"))).toBe(true);
  });

  it("usa nomes de exibição amigáveis para autores conhecidos", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    expect(authors.find((a) => a.slug === "deepseek")?.displayName).toBe("DeepSeek");
    expect(authors.find((a) => a.slug === "openai")?.displayName).toBe("OpenAI");
  });

  it("ordena autores alfabeticamente pelo nome de exibição", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    const names = authors.map((a) => a.displayName);
    const sorted = [...names].sort((a, b) => a.localeCompare(b));
    expect(names).toEqual(sorted);
  });

  it("dentro de um autor, ordena do mais barato pro mais caro, grátis primeiro", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    const qwen = authors.find((a) => a.slug === "qwen")!;
    expect(qwen.models[0].id).toBe("qwen/qwen3-coder:free");
    expect(qwen.models[0].free).toBe(true);
    expect(qwen.models[1].id).toBe("qwen/qwen3-max");
  });

  it("marca hasFree quando há ao menos um modelo 0/0 no autor", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    expect(authors.find((a) => a.slug === "qwen")?.hasFree).toBe(true);
    expect(authors.find((a) => a.slug === "openai")?.hasFree).toBe(false);
  });

  it("detecta suporte a tool-calling via supported_parameters", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE }));
    const authors = await fetchOpenRouterCatalog();
    const qwenMax = authors.find((a) => a.slug === "qwen")?.models.find((m) => m.id === "qwen/qwen3-max");
    const qwenFree = authors.find((a) => a.slug === "qwen")?.models.find((m) => m.id === "qwen/qwen3-coder:free");
    expect(qwenMax?.supportsTools).toBe(false);
    expect(qwenFree?.supportsTools).toBe(true);
  });

  it("cacheia em memória — chamadas subsequentes dentro do TTL não rechamam fetch", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => SAMPLE });
    vi.stubGlobal("fetch", mockFetch);
    await fetchOpenRouterCatalog();
    await fetchOpenRouterCatalog();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("propaga erro quando o endpoint responde não-ok, pro chamador tratar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(fetchOpenRouterCatalog()).rejects.toThrow();
  });

  it("propaga erro de rede", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await expect(fetchOpenRouterCatalog()).rejects.toThrow("network down");
  });
});
