import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { d as useNavigate } from "../_libs/tanstack__react-router.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { d as criarLinkFn, e as atualizarLinkFn } from "./payment-link.functions-CR3JXj98.mjs";
import { l as listarProdutosFn } from "./product.functions-k4hpLfQW.mjs";
import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { v as LoaderCircle, ai as Upload } from "../_libs/lucide-react.mjs";
import { o as objectType, s as stringType, e as enumType, n as numberType } from "../_libs/zod.mjs";
const listarCuponsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("2ec99ba1f1a17c8374682bf6a43bef241b6b3d1e704cd46766e6940ce579f543"));
const criarCupomFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  code: stringType().min(1).max(40),
  discountType: enumType(["percent", "fixed"]),
  discountValue: numberType().int().positive(),
  paymentLinkId: stringType().uuid().nullable().optional(),
  maxRedemptions: numberType().int().nonnegative().nullable().optional(),
  expiresAt: stringType().datetime().nullable().optional()
})).handler(createSsrRpc("7f2979fc347c8ae15dbf82a1e44a935d061354d8fb1182497f96afa7220ce555"));
const excluirCupomFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(createSsrRpc("f1f05d157f7376090e81da7ceba71eebd2d3156ec159bf5a3e3fe9780c60661f"));
const uploadAssetFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  mime: enumType(["image/png", "image/jpeg", "image/webp"]),
  dataBase64: stringType().min(1).max(15e5)
  // ~1MB em base64
})).handler(createSsrRpc("e28d429f12452e6a73a029d048bc4caa1ea4b3f7a1d28002473bb255476ab5e2"));
const reaisToCents = (s) => Math.round(parseFloat(s.replace(",", ".")) * 100);
function LinkEditor({ initial, mode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = reactExports.useState("preco");
  const [title, setTitle] = reactExports.useState(initial.title ?? "");
  const [description, setDescription] = reactExports.useState(initial.description ?? "");
  const [priceMode, setPriceMode] = reactExports.useState(initial.priceMode ?? "fixed");
  const [productId, setProductId] = reactExports.useState(initial.productId ?? "");
  const [amount, setAmount] = reactExports.useState(initial.amountReais ?? "");
  const [min, setMin] = reactExports.useState(initial.minReais ?? "");
  const [max, setMax] = reactExports.useState(initial.maxReais ?? "");
  const [feeMode, setFeeMode] = reactExports.useState(initial.feeMode ?? "absorb");
  const [bannerAssetId, setBannerAssetId] = reactExports.useState(initial.bannerAssetId ?? null);
  const [primaryColor, setPrimaryColor] = reactExports.useState(initial.primaryColor ?? "#10b981");
  const [accentColor, setAccentColor] = reactExports.useState(initial.accentColor ?? "#0ea5e9");
  const [collectPayerName, setCollectPayerName] = reactExports.useState(initial.collectPayerName ?? true);
  const [expiresAt, setExpiresAt] = reactExports.useState(initial.expiresAt ?? "");
  const [maxUses, setMaxUses] = reactExports.useState(initial.maxUses ?? "");
  const [uploading, setUploading] = reactExports.useState(false);
  const fileRef = reactExports.useRef(null);
  const { data: produtos = [] } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const buildPayload = () => ({
    title,
    description: description || void 0,
    priceMode,
    productId: priceMode === "product" ? productId || null : null,
    amountCents: priceMode === "fixed" && amount ? reaisToCents(amount) : null,
    minAmountCents: priceMode === "open" && min ? reaisToCents(min) : null,
    maxAmountCents: priceMode === "open" && max ? reaisToCents(max) : null,
    feeMode,
    bannerAssetId,
    primaryColor,
    accentColor,
    collectPayerName,
    expiresAt: expiresAt ? (/* @__PURE__ */ new Date(expiresAt + "T23:59:59")).toISOString() : null,
    maxUses: maxUses ? parseInt(maxUses, 10) : null
  });
  const salvar = useMutation({
    mutationFn: async () => {
      const payload = buildPayload();
      if (mode === "novo") return criarLinkFn({ data: payload });
      return atualizarLinkFn({ data: { id: initial.id, ...payload } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-links"] });
      toast.success(mode === "novo" ? "Link criado!" : "Link atualizado!");
      navigate({ to: "/app/links" });
    },
    onError: (e) => toast.error(e?.message ?? "Não foi possível salvar")
  });
  const handleFile = async (file) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use PNG, JPEG ou WebP");
      return;
    }
    if (file.size > 1048576) {
      toast.error("Imagem acima de 1 MB");
      return;
    }
    setUploading(true);
    try {
      const dataBase64 = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result.split(",")[1]);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      const r = await uploadAssetFn({ data: { mime: file.type, dataBase64 } });
      setBannerAssetId(r.id);
      toast.success("Banner enviado");
    } catch (e) {
      toast.error(e?.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  };
  const tabBtn = (id, label) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setTab(id), className: tab === id ? "rounded-lg bg-gradient-brand px-3 py-1.5 text-sm font-medium text-primary-foreground" : "rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted", children: label });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-6 lg:grid-cols-[1fr_380px]", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: title, onChange: (e) => setTitle(e.target.value), placeholder: "Título do link (ex.: Consultoria 1h)", className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-lg font-semibold" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("textarea", { value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Descrição (opcional)", rows: 2, className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap gap-1 rounded-xl border border-border p-1", children: [
        tabBtn("preco", "Preço"),
        tabBtn("aparencia", "Aparência"),
        tabBtn("regras", "Regras"),
        tabBtn("cupons", "Cupons")
      ] }),
      tab === "preco" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 rounded-2xl border border-border bg-card p-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-2", children: ["fixed", "open", "product"].map((m) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setPriceMode(m), className: priceMode === m ? "rounded-lg border-2 border-primary px-3 py-2 text-sm font-medium" : "rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground", children: m === "fixed" ? "Valor fixo" : m === "open" ? "Cliente escolhe" : "Produto" }, m)) }),
        priceMode === "fixed" && /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
          "Valor (R$)",
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: amount, onChange: (e) => setAmount(e.target.value), inputMode: "decimal", placeholder: "0,00", className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" })
        ] }),
        priceMode === "open" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
            "Mínimo (R$)",
            /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: min, onChange: (e) => setMin(e.target.value), inputMode: "decimal", placeholder: "0,00", className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
            "Máximo (R$)",
            /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: max, onChange: (e) => setMax(e.target.value), inputMode: "decimal", placeholder: "0,00", className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" })
          ] })
        ] }),
        priceMode === "product" && /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
          "Produto",
          /* @__PURE__ */ jsxRuntimeExports.jsxs("select", { value: productId, onChange: (e) => setProductId(e.target.value), className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "", children: "Selecione..." }),
            produtos.map((p) => /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: p.id, children: p.name }, p.id))
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex items-center gap-3 rounded-xl border border-border p-3 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "checkbox", checked: feeMode === "pass", onChange: (e) => setFeeMode(e.target.checked ? "pass" : "absorb") }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("b", { children: "Repassar taxa ao cliente." }),
            " Ligado: o cliente paga a taxa por cima e você recebe o valor cheio. Desligado: a taxa sai do que você recebe."
          ] })
        ] })
      ] }),
      tab === "aparencia" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 rounded-2xl border border-border bg-card p-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium", children: "Banner do checkout" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { ref: fileRef, type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onChange: (e) => e.target.files?.[0] && handleFile(e.target.files[0]) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => fileRef.current?.click(), disabled: uploading, className: "mt-2 inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm", children: [
            uploading ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Upload, { className: "h-4 w-4" }),
            " ",
            bannerAssetId ? "Trocar banner" : "Enviar banner"
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
            "Cor primária",
            /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "color", value: primaryColor, onChange: (e) => setPrimaryColor(e.target.value), className: "mt-1 h-10 w-full rounded-lg border border-border" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
            "Cor de destaque",
            /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "color", value: accentColor, onChange: (e) => setAccentColor(e.target.value), className: "mt-1 h-10 w-full rounded-lg border border-border" })
          ] })
        ] })
      ] }),
      tab === "regras" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 rounded-2xl border border-border bg-card p-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
          "Validade (opcional)",
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "date", value: expiresAt, onChange: (e) => setExpiresAt(e.target.value), className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
          "Limite de pagamentos (opcional)",
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: maxUses, onChange: (e) => setMaxUses(e.target.value.replace(/\D/g, "")), inputMode: "numeric", placeholder: "ilimitado", className: "mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex items-center gap-3 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "checkbox", checked: collectPayerName, onChange: (e) => setCollectPayerName(e.target.checked) }),
          " Pedir o nome do cliente no checkout"
        ] })
      ] }),
      tab === "cupons" && /* @__PURE__ */ jsxRuntimeExports.jsx(CuponsTab, { linkId: initial.id }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => salvar.mutate(), disabled: salvar.isPending, className: "inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-60", children: [
        salvar.isPending && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }),
        " ",
        mode === "novo" ? "Criar link" : "Salvar alterações"
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "lg:sticky lg:top-20 h-fit", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-2 text-xs font-medium text-muted-foreground", children: "Pré-visualização do checkout" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "overflow-hidden rounded-2xl border border-border shadow-elevated", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-24", style: { background: bannerAssetId ? `center/cover url(/api/link-asset/${bannerAssetId})` : `linear-gradient(135deg, ${primaryColor}, ${accentColor})` } }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3 p-5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-lg font-bold text-foreground", children: title || "Título do link" }),
          description && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: description }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-2xl font-bold", style: { color: primaryColor }, children: priceMode === "fixed" && amount ? `R$ ${amount}` : priceMode === "open" ? "Você escolhe" : "—" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: "w-full rounded-xl py-3 text-sm font-semibold text-white", style: { background: primaryColor }, children: "Pagar com PIX" })
        ] })
      ] })
    ] })
  ] });
}
function CuponsTab({ linkId }) {
  const qc = useQueryClient();
  const { data: cupons = [] } = useQuery({ queryKey: ["cupons"], queryFn: () => listarCuponsFn() });
  const [code, setCode] = reactExports.useState("");
  const [type, setType] = reactExports.useState("percent");
  const [value, setValue] = reactExports.useState("");
  const criar = useMutation({
    mutationFn: () => criarCupomFn({ data: { code, discountType: type, discountValue: type === "percent" ? Math.round(parseFloat(value) * 100) : Math.round(parseFloat(value.replace(",", ".")) * 100), paymentLinkId: linkId ?? null } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cupons"] });
      setCode("");
      setValue("");
      toast.success("Cupom criado");
    },
    onError: (e) => toast.error(e?.message ?? "Falha ao criar cupom")
  });
  const excluir = useMutation({ mutationFn: (id) => excluirCupomFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["cupons"] }) });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 rounded-2xl border border-border bg-card p-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-3 sm:grid-cols-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: code, onChange: (e) => setCode(e.target.value.toUpperCase()), placeholder: "CÓDIGO", className: "rounded-xl border border-border bg-background px-3 py-2 text-sm" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("select", { value: type, onChange: (e) => setType(e.target.value), className: "rounded-xl border border-border bg-background px-3 py-2 text-sm", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "percent", children: "%" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "fixed", children: "R$" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value, onChange: (e) => setValue(e.target.value), inputMode: "decimal", placeholder: type === "percent" ? "10" : "5,00", className: "rounded-xl border border-border bg-background px-3 py-2 text-sm" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => criar.mutate(), disabled: !code || !value || criar.isPending, className: "rounded-xl bg-gradient-brand px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60", children: "Adicionar" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("ul", { className: "space-y-2", children: [
      cupons.map((c) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("b", { children: c.code }),
          " — ",
          c.discountType === "percent" ? `${c.discountValue / 100}%` : `R$ ${(c.discountValue / 100).toFixed(2)}`,
          " ",
          c.redeemedCount > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-muted-foreground", children: [
            "· ",
            c.redeemedCount,
            " uso(s)"
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => excluir.mutate(c.id), className: "text-destructive hover:underline", children: "Excluir" })
      ] }, c.id)),
      cupons.length === 0 && /* @__PURE__ */ jsxRuntimeExports.jsx("li", { className: "text-sm text-muted-foreground", children: "Nenhum cupom ainda." })
    ] })
  ] });
}
export {
  LinkEditor as L
};
