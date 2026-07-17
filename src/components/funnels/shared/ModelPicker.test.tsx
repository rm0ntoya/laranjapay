// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ModelPicker } from "./ModelPicker";

vi.mock("@/lib/api/openrouter.functions", () => ({
  listAiModelsFn: vi.fn(),
}));

afterEach(() => cleanup());

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const CATALOG = {
  authors: [
    {
      slug: "qwen",
      displayName: "Qwen",
      hasFree: true,
      models: [
        { id: "qwen/qwen3-coder:free", name: "Qwen3 Coder", promptPrice: 0, completionPrice: 0, avgPrice: 0, free: true, contextLength: 128000, supportsTools: true },
        { id: "qwen/qwen3-max", name: "Qwen3 Max", promptPrice: 0.0000009, completionPrice: 0.0000012, avgPrice: 0.00000105, free: false, contextLength: 32000, supportsTools: false },
      ],
    },
    {
      slug: "openai",
      displayName: "OpenAI",
      hasFree: false,
      models: [
        { id: "openai/gpt-5", name: "GPT-5", promptPrice: 0.000005, completionPrice: 0.000015, avgPrice: 0.00001, free: false, contextLength: 128000, supportsTools: true },
      ],
    },
  ],
  error: null,
};

describe("ModelPicker", () => {
  it("mostra as famílias e os modelos da família selecionada por padrão", async () => {
    const { listAiModelsFn } = await import("@/lib/api/openrouter.functions");
    vi.mocked(listAiModelsFn).mockResolvedValue(CATALOG as never);
    renderWithClient(<ModelPicker value="qwen/qwen3-coder:free" onChange={() => {}} />);
    await screen.findByText("Qwen");
    expect(screen.getByText("OpenAI")).toBeTruthy();
    expect(screen.getByText("Qwen3 Coder")).toBeTruthy();
    expect(screen.getByText("Qwen3 Max")).toBeTruthy();
  });

  it("filtra famílias pelo texto de busca", async () => {
    const { listAiModelsFn } = await import("@/lib/api/openrouter.functions");
    vi.mocked(listAiModelsFn).mockResolvedValue(CATALOG as never);
    renderWithClient(<ModelPicker value="qwen/qwen3-coder:free" onChange={() => {}} />);
    await screen.findByText("Qwen");
    const authorSearch = screen.getByPlaceholderText("Buscar família/autor...");
    fireEvent.change(authorSearch, { target: { value: "open" } });
    expect(screen.queryByText("Qwen")).toBeNull();
    expect(screen.getByText("OpenAI")).toBeTruthy();
  });

  it("filtra modelos pelo texto de busca dentro da família ativa", async () => {
    const { listAiModelsFn } = await import("@/lib/api/openrouter.functions");
    vi.mocked(listAiModelsFn).mockResolvedValue(CATALOG as never);
    renderWithClient(<ModelPicker value="qwen/qwen3-coder:free" onChange={() => {}} />);
    await screen.findByText("Qwen3 Coder");
    const modelSearch = screen.getByPlaceholderText("Buscar modelo...");
    fireEvent.change(modelSearch, { target: { value: "max" } });
    expect(screen.queryByText("Qwen3 Coder")).toBeNull();
    expect(screen.getByText("Qwen3 Max")).toBeTruthy();
  });

  it("permite selecionar qualquer modelo do catálogo ao vivo, não só um curado", async () => {
    const { listAiModelsFn } = await import("@/lib/api/openrouter.functions");
    vi.mocked(listAiModelsFn).mockResolvedValue(CATALOG as never);
    const onChange = vi.fn();
    renderWithClient(<ModelPicker value="qwen/qwen3-coder:free" onChange={onChange} />);
    await screen.findByText("Qwen3 Max");
    fireEvent.click(screen.getByText("Qwen3 Max"));
    expect(onChange).toHaveBeenCalledWith("qwen/qwen3-max");
  });

  it("mostra mensagem amigável quando o catálogo falha e não há modelos em cache", async () => {
    const { listAiModelsFn } = await import("@/lib/api/openrouter.functions");
    vi.mocked(listAiModelsFn).mockResolvedValue({ authors: [], error: "Não foi possível carregar o catálogo de modelos agora, tente novamente." } as never);
    renderWithClient(<ModelPicker value="" onChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/Não foi possível carregar o catálogo/)).toBeTruthy());
  });
});
