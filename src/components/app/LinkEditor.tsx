import { useState, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload, Loader2, X, Plus, Zap, Building2, Layers, Palette, Lightbulb, Mail, CreditCard, FileText } from "lucide-react";
import { criarLinkFn, atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { listarOfertasAtivasFn } from "@/lib/api/product.functions";
import { listarCuponsFn, criarCupomFn, excluirCupomFn } from "@/lib/api/coupon.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";
import type { CreatorPack } from "@/db/schema";
import type { WalletId } from "@/lib/payments/types";

type PriceMode = "fixed" | "open" | "offer";
type FeeMode = "absorb" | "pass";
type FieldMode = "off" | "optional" | "required";

/** Nomes de exibição — nunca expomos o provedor real ao usuário final. */
const WALLET_LABEL: Record<WalletId, string> = {
  onlyup: "PIX Principal",
  ggpix: "PIX Plus",
  asaas: "PIX Turbo",
};

export interface LinkEditorInitial {
  id?: string;
  slug?: string;
  title?: string;
  description?: string;
  priceMode?: PriceMode;
  offerId?: string | null;
  amountReais?: string;
  minReais?: string;
  maxReais?: string;
  feeMode?: FeeMode;
  wallet?: WalletId;
  acceptsBoleto?: boolean;
  acceptsCard?: boolean;
  maxInstallments?: number;
  maxInstallmentsNoInterest?: number;
  bannerAssetId?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: "off" | "optional" | "required";
  emailFieldMode?: "off" | "optional" | "required";
  cpfFieldMode?: "off" | "optional" | "required";
  expiresAt?: string; // yyyy-mm-dd
  maxUses?: string;
  checkoutTemplate?: "simples" | "creator" | "formal" | "completo";
  creatorPacksJson?: string | null;
  previewAssetIdsJson?: string | null;
  hasDelivery?: boolean;
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
}

const reaisToCents = (s: string) => Math.round(parseFloat(s.replace(",", ".")) * 100);

export function LinkEditor({
  initial,
  mode,
}: {
  initial: LinkEditorInitial;
  mode: "novo" | "editar";
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"preco" | "aparencia" | "regras" | "cupons" | "modelo" | "entrega" | "previa">("preco");
  const [title, setTitle] = useState(initial.title ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode ?? "fixed");
  const [offerId, setOfferId] = useState(initial.offerId ?? "");
  const [amount, setAmount] = useState(initial.amountReais ?? "");
  const [min, setMin] = useState(initial.minReais ?? "");
  const [max, setMax] = useState(initial.maxReais ?? "");
  const [feeMode, setFeeMode] = useState<FeeMode>(initial.feeMode ?? "absorb");
  const [wallet, setWallet] = useState<WalletId>(initial.wallet ?? "onlyup");
  const [acceptsBoleto, setAcceptsBoleto] = useState(initial.acceptsBoleto ?? false);
  const [acceptsCard, setAcceptsCard] = useState(initial.acceptsCard ?? false);
  const [maxInstallments, setMaxInstallments] = useState(initial.maxInstallments ?? 1);
  const [maxInstallmentsNoInterest, setMaxInstallmentsNoInterest] = useState(initial.maxInstallmentsNoInterest ?? 1);
  const handleWalletChange = (w: WalletId) => {
    setWallet(w);
    if (w !== "asaas") setAcceptsBoleto(false);
  };
  const [bannerAssetId, setBannerAssetId] = useState<string | null>(initial.bannerAssetId ?? null);
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor ?? "#10b981");
  const [accentColor, setAccentColor] = useState(initial.accentColor ?? "#0ea5e9");
  const [nameFieldMode, setNameFieldMode] = useState<FieldMode>(
    initial.nameFieldMode ?? "required",
  );
  const [emailFieldMode, setEmailFieldMode] = useState<FieldMode>(initial.emailFieldMode ?? "off");
  const [cpfFieldMode, setCpfFieldMode] = useState<FieldMode>(initial.cpfFieldMode ?? "off");
  const [expiresAt, setExpiresAt] = useState(initial.expiresAt ?? "");
  const [maxUses, setMaxUses] = useState(initial.maxUses ?? "");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [checkoutTemplate, setCheckoutTemplate] = useState<"simples" | "creator" | "formal" | "completo">(
    initial.checkoutTemplate ?? "simples",
  );
  const [creatorPacks, setCreatorPacks] = useState<CreatorPack[]>(
    initial.creatorPacksJson
      ? JSON.parse(initial.creatorPacksJson)
      : [
          { label: "Básico", priceCents: 2900, description: "10 fotos", featured: false },
          { label: "Premium", priceCents: 5900, description: "30 fotos + 5 vídeos", featured: true },
          { label: "VIP", priceCents: 9900, description: "Tudo + chat", featured: false },
        ],
  );
  const [previewAssetIds, setPreviewAssetIds] = useState<string[]>(
    initial.previewAssetIdsJson ? JSON.parse(initial.previewAssetIdsJson) : [],
  );
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const previewFileRef = useRef<HTMLInputElement>(null);
  const [hasDelivery, setHasDelivery] = useState(initial.hasDelivery ?? false);
  const [deliveryContent, setDeliveryContent] = useState(initial.deliveryContent ?? "");
  const [deliveryEmailSubject, setDeliveryEmailSubject] = useState(initial.deliveryEmailSubject ?? "");
  const [deliveryEmailBody, setDeliveryEmailBody] = useState(initial.deliveryEmailBody ?? "");
  const [showDeliveryEmailCustom, setShowDeliveryEmailCustom] = useState(false);

  const { data: ofertas = [] } = useQuery({
    queryKey: ["ofertas-ativas"],
    queryFn: () => listarOfertasAtivasFn(),
  });

  const effectivePriceMode: PriceMode = checkoutTemplate === "creator" ? "open" : priceMode;

  // Só estes modelos de checkout renderizam a opção de boleto pro comprador
  // (simples/creator não têm seletor de método). Boleto exige carteira asaas E um
  // desses modelos — senão o toggle não teria efeito no checkout (era um no-op silencioso).
  const BOLETO_TEMPLATES = ["formal", "completo"] as const;
  const templateSuportaBoleto = (BOLETO_TEMPLATES as readonly string[]).includes(checkoutTemplate);
  const boletoDisponivel = wallet === "asaas" && templateSuportaBoleto;

  const buildPayload = () => ({
    title,
    description: description || undefined,
    priceMode: effectivePriceMode,
    offerId: effectivePriceMode === "offer" ? offerId || null : null,
    amountCents: effectivePriceMode === "fixed" && amount ? reaisToCents(amount) : null,
    minAmountCents:
      effectivePriceMode === "open" && checkoutTemplate !== "creator" && min
        ? reaisToCents(min)
        : checkoutTemplate === "creator"
          ? Math.min(...creatorPacks.map((p) => p.priceCents))
          : null,
    maxAmountCents:
      effectivePriceMode === "open" && checkoutTemplate !== "creator" && max
        ? reaisToCents(max)
        : checkoutTemplate === "creator"
          ? Math.max(...creatorPacks.map((p) => p.priceCents))
          : null,
    feeMode,
    wallet,
    acceptsBoleto: boletoDisponivel ? acceptsBoleto : false,
    acceptsCard,
    maxInstallments: acceptsCard ? maxInstallments : 1,
    maxInstallmentsNoInterest: acceptsCard ? Math.min(maxInstallmentsNoInterest, maxInstallments) : 1,
    bannerAssetId,
    primaryColor,
    accentColor,
    nameFieldMode,
    emailFieldMode,
    cpfFieldMode,
    expiresAt: expiresAt ? new Date(expiresAt + "T23:59:59").toISOString() : null,
    maxUses: maxUses ? parseInt(maxUses, 10) : null,
    checkoutTemplate,
    creatorPacksJson: checkoutTemplate === "creator" ? JSON.stringify(creatorPacks) : null,
    previewAssetIdsJson: checkoutTemplate === "creator" ? JSON.stringify(previewAssetIds) : null,
    hasDelivery,
    deliveryContent: hasDelivery ? (deliveryContent || null) : null,
    deliveryEmailSubject: hasDelivery ? (deliveryEmailSubject || null) : null,
    deliveryEmailBody: hasDelivery ? (deliveryEmailBody || null) : null,
  });

  const salvar = useMutation({
    mutationFn: async () => {
      const payload = buildPayload();
      if (mode === "novo") return criarLinkFn({ data: payload });
      return atualizarLinkFn({ data: { id: initial.id!, ...payload } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-links"] });
      toast.success(mode === "novo" ? "Link criado!" : "Link atualizado!");
      navigate({ to: "/app/links" });
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Não foi possível salvar"),
  });

  const handleFile = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use PNG, JPEG ou WebP");
      return;
    }
    if (file.size > 1_048_576) {
      toast.error("Imagem acima de 1 MB");
      return;
    }
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res((fr.result as string).split(",")[1]);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      const r = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
      setBannerAssetId(r.id);
      toast.success("Banner enviado");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  const handlePreviewFile = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use PNG, JPEG ou WebP");
      return;
    }
    if (file.size > 2_097_152) {
      toast.error("Imagem acima de 2 MB");
      return;
    }
    setUploadingPreview(true);
    try {
      const dataBase64 = await new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res((fr.result as string).split(",")[1]);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      const r = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
      setPreviewAssetIds((prev) => [...prev, r.id]);
      toast.success("Imagem adicionada");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploadingPreview(false);
    }
  };

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={
        tab === id
          ? "rounded-lg bg-[#ff6a00] px-3.5 py-2 text-[13px] font-medium text-white transition-colors"
          : "rounded-lg px-3.5 py-2 text-[13px] font-medium text-white/55 transition-colors hover:text-white"
      }
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="space-y-5">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Título do link (ex.: Consultoria 1h)"
          className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descrição (opcional)"
          rows={2}
          className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />

        <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {tabBtn("preco", "Preço")}
          {tabBtn("aparencia", "Aparência")}
          {tabBtn("regras", "Regras")}
          {tabBtn("cupons", "Cupons")}
          {tabBtn("modelo", "Modelo")}
          {tabBtn("entrega", "Entrega")}
          {tabBtn("previa", "Prévia")}
        </div>

        {tab === "preco" && (
          <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="inline-flex flex-wrap gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              {(["fixed", "open", "offer"] as PriceMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setPriceMode(m)}
                  className={
                    priceMode === m
                      ? "rounded-lg bg-[#ff6a00] px-3.5 py-2 text-[13px] font-medium text-white transition-colors"
                      : "rounded-lg px-3.5 py-2 text-[13px] font-medium text-white/55 transition-colors hover:text-white"
                  }
                >
                  {m === "fixed"
                    ? "Valor fixo"
                    : m === "open"
                      ? "Cliente escolhe"
                      : "Oferta de produto"}
                </button>
              ))}
            </div>
            {priceMode === "fixed" && (
              <label className="block text-sm text-white/70">
                Valor (R$)
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="0,00"
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
                />
                <span className="mt-1 block text-xs text-white/45">
                  Valor mínimo: R$ 5,00
                </span>
              </label>
            )}
            {priceMode === "open" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm text-white/70">
                  Mínimo (R$)
                  <input
                    value={min}
                    onChange={(e) => setMin(e.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
                  />
                  <span className="mt-1 block text-xs text-white/45">
                    Mínimo permitido: R$ 5,00
                  </span>
                </label>
                <label className="block text-sm text-white/70">
                  Máximo (R$)
                  <input
                    value={max}
                    onChange={(e) => setMax(e.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
                  />
                </label>
              </div>
            )}
            {priceMode === "offer" && (
              <label
                className="block text-sm font-medium text-white/70"
                htmlFor="link-offer-select"
              >
                Oferta
                <select
                  id="link-offer-select"
                  value={offerId}
                  onChange={(e) => setOfferId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5 text-sm"
                >
                  <option value="">Selecione...</option>
                  {ofertas.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.productName} — {o.internalName}
                    </option>
                  ))}
                </select>
                {ofertas.length === 0 && (
                  <span className="mt-1 block text-xs text-white/45">
                    Nenhuma oferta ativa. Crie um produto e defina um preço em "Produtos" primeiro.
                  </span>
                )}
              </label>
            )}
            <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#ff6a00]"
                checked={feeMode === "pass"}
                onChange={(e) => setFeeMode(e.target.checked ? "pass" : "absorb")}
              />
              <span>
                <b>Repassar taxa ao cliente.</b> Ligado: o cliente paga a taxa por cima e você
                recebe o valor cheio. Desligado: a taxa sai do que você recebe.
              </span>
            </label>

            <div className="space-y-2">
              <p className="text-sm font-medium">Carteira de recebimento</p>
              <div className="flex flex-wrap gap-2">
                {(["onlyup", "ggpix", "asaas"] as WalletId[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => handleWalletChange(w)}
                    className={
                      wallet === w
                        ? "rounded-lg border-2 border-primary px-3 py-2 text-sm font-medium"
                        : "rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground"
                    }
                  >
                    {WALLET_LABEL[w]}
                  </button>
                ))}
              </div>
            </div>

            {boletoDisponivel && (
              <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={acceptsBoleto}
                  onChange={(e) => setAcceptsBoleto(e.target.checked)}
                />
                <span>
                  <b>Aceitar pagamento por boleto.</b> O comprador poderá escolher pagar por
                  boleto bancário além do PIX neste link.
                </span>
              </label>
            )}
            {wallet === "asaas" && !templateSuportaBoleto && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                O boleto está disponível apenas nos modelos de checkout <b>Formal</b> e{" "}
                <b>Completo</b> (aba Modelo). Troque o modelo para oferecer boleto neste link.
              </p>
            )}

            <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
              <input
                type="checkbox"
                checked={acceptsCard}
                onChange={(e) => setAcceptsCard(e.target.checked)}
              />
              <span>
                <b>Aceitar cartão de crédito.</b> O comprador poderá pagar com cartão de crédito
                (à vista ou parcelado) além do PIX neste link.
              </span>
            </label>

            {acceptsCard && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Parcelamento máximo</p>
                <select
                  value={maxInstallments}
                  onChange={(e) => setMaxInstallments(parseInt(e.target.value, 10))}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1x (à vista)" : `${n}x`}
                    </option>
                  ))}
                </select>

                <div className="mt-3">
                  <p className="text-sm font-medium">Sem juros até</p>
                  <select
                    value={maxInstallmentsNoInterest}
                    onChange={(e) => setMaxInstallmentsNoInterest(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  >
                    {Array.from({ length: maxInstallments }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}x sem juros{n < maxInstallments ? ` (acima de ${n}x, juros pro comprador)` : " (todas sem juros)"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "aparencia" && (
          <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div>
              <p className="text-sm font-medium text-white">Banner do checkout</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}{" "}
                {bannerAssetId ? "Trocar banner" : "Enviar banner"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm text-white/70">
                Cor primária
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-transparent"
                />
              </label>
              <label className="block text-sm text-white/70">
                Cor de destaque
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-transparent"
                />
              </label>
            </div>
          </div>
        )}

        {tab === "regras" && (
          <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <label className="block text-sm text-white/70">
              Validade (opcional)
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
              />
            </label>
            <label className="block text-sm text-white/70">
              Limite de pagamentos (opcional)
              <input
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                placeholder="ilimitado"
                className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-sm text-white/70" htmlFor="field-mode-name">
                Nome
                <select
                  id="field-mode-name"
                  aria-label="Nome"
                  value={nameFieldMode}
                  onChange={(e) => setNameFieldMode(e.target.value as FieldMode)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
                >
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
              <label className="block text-sm text-white/70" htmlFor="field-mode-email">
                Email
                <select
                  id="field-mode-email"
                  aria-label="Email"
                  value={emailFieldMode}
                  onChange={(e) => setEmailFieldMode(e.target.value as FieldMode)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
                >
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
              <label className="block text-sm text-white/70" htmlFor="field-mode-cpf">
                CPF
                <select
                  id="field-mode-cpf"
                  aria-label="CPF"
                  value={cpfFieldMode}
                  onChange={(e) => setCpfFieldMode(e.target.value as FieldMode)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
                >
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {tab === "modelo" && (
          <div className="space-y-5 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <p className="text-sm font-medium text-white">Modelo de checkout</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {([
                { id: "simples", title: "Simples / Express", subtitle: "mínimo de fricção, ideal para produtos digitais", Icon: Zap },
                { id: "formal", title: "Formal / Corporativo", subtitle: "2 colunas, todos os campos, aspecto profissional", Icon: Building2 },
                { id: "completo", title: "Completo / Multi-Etapas", subtitle: "PIX + cartão + boleto + wallets", Icon: Layers },
                { id: "creator", title: "Creator / Premium", subtitle: "prévias, packs, conteúdo exclusivo", Icon: Palette },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setCheckoutTemplate(t.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors ${
                    checkoutTemplate === t.id
                      ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]"
                      : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
                  }`}
                >
                  <t.Icon className={`h-6 w-6 ${checkoutTemplate === t.id ? "text-[#ff8a3d]" : "text-white/70"}`} />
                  <p className={`text-[13.5px] font-semibold ${checkoutTemplate === t.id ? "text-white" : "text-white/80"}`}>
                    {t.title}
                  </p>
                  <p className="text-[12px] text-white/45">{t.subtitle}</p>
                </button>
              ))}
            </div>

            {checkoutTemplate === "creator" && (
              <div className="space-y-5">
                <p className="rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb566]">
                  Modo Creator: priceMode será definido como "aberto" automaticamente. Os packs
                  definem os valores mínimo e máximo.
                </p>

                {/* Preview media uploads */}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-white">Imagens de prévia gratuita</p>
                  <input
                    ref={previewFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) {
                        Array.from(e.target.files).forEach((f) => handlePreviewFile(f));
                        e.target.value = "";
                      }
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    {previewAssetIds.map((id) => (
                      <div key={id} className="relative h-20 w-20 overflow-hidden rounded-lg border border-white/[0.08]">
                        <img
                          src={`/api/link-asset/${id}`}
                          alt="preview"
                          className="h-full w-full object-cover"
                        />
                        <button
                          onClick={() => setPreviewAssetIds((prev) => prev.filter((x) => x !== id))}
                          className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => previewFileRef.current?.click()}
                      disabled={uploadingPreview}
                      className="grid h-20 w-20 place-items-center rounded-lg border border-dashed border-white/[0.15] text-white/40 transition-colors hover:border-white/30 hover:text-white/80"
                    >
                      {uploadingPreview ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Plus className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Pack editor */}
                <div className="space-y-3">
                  <p className="text-sm font-medium text-white">Packs de conteúdo</p>
                  {creatorPacks.map((pack, i) => (
                    <div key={i} className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                      <div className="flex items-center gap-2">
                        <input
                          value={pack.label}
                          onChange={(e) => {
                            const next = [...creatorPacks];
                            next[i] = { ...next[i], label: e.target.value };
                            setCreatorPacks(next);
                          }}
                          placeholder="Nome do pack"
                          className="flex-1 rounded-lg border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-1.5 text-sm"
                        />
                        <input
                          value={(pack.priceCents / 100).toFixed(2).replace(".", ",")}
                          onChange={(e) => {
                            const next = [...creatorPacks];
                            next[i] = {
                              ...next[i],
                              priceCents: Math.round(
                                parseFloat(e.target.value.replace(",", ".")) * 100,
                              ),
                            };
                            setCreatorPacks(next);
                          }}
                          inputMode="decimal"
                          placeholder="R$ 0,00"
                          className="w-28 rounded-lg border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-1.5 text-sm"
                        />
                      </div>
                      <input
                        value={pack.description}
                        onChange={(e) => {
                          const next = [...creatorPacks];
                          next[i] = { ...next[i], description: e.target.value };
                          setCreatorPacks(next);
                        }}
                        placeholder="Descrição (ex.: 30 fotos + 5 vídeos)"
                        className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-1.5 text-sm"
                      />
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={!!pack.featured}
                          onChange={(e) => {
                            const next = [...creatorPacks];
                            next[i] = { ...next[i], featured: e.target.checked };
                            setCreatorPacks(next);
                          }}
                          className="h-3.5 w-3.5 accent-[#ff6a00]"
                        />
                        <span className="text-white/55">Destacar como popular</span>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "cupons" && <CuponsTab linkId={initial.id} />}

        {tab === "entrega" && (
          <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#ff6a00]"
                checked={hasDelivery}
                onChange={(e) => setHasDelivery(e.target.checked)}
              />
              <span>
                <b>Fazer entrega após pagamento.</b> Quando ativado, enviamos um email automático ao comprador com o conteúdo definido abaixo.
              </span>
            </label>

            {hasDelivery && (
              <div className="space-y-4">
                <label className="block text-sm text-white/70">
                  O que será entregue <span className="text-destructive">*</span>
                  <textarea
                    value={deliveryContent}
                    onChange={(e) => setDeliveryContent(e.target.value)}
                    rows={5}
                    placeholder="Ex.: Acesse seu curso em https://... com login: {{email}} e senha: ABC123&#10;&#10;Grupo exclusivo: https://t.me/..."
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-3 text-sm"
                  />
                  <span className="mt-1 block text-xs text-white/45">
                    Este texto será incluído no email enviado ao comprador após a confirmação do pagamento.
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowDeliveryEmailCustom((v) => !v)}
                  className="text-sm text-white/50 underline underline-offset-2 transition-colors hover:text-white/80"
                >
                  {showDeliveryEmailCustom ? "▲ Ocultar" : "▼ Personalizar email (opcional)"}
                </button>

                {showDeliveryEmailCustom && (
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                    <p className="text-xs text-white/45">
                      Variáveis disponíveis: <code className="rounded bg-white/[0.08] px-1">{"{{nome}}"}</code>, <code className="rounded bg-white/[0.08] px-1">{"{{produto}}"}</code>, <code className="rounded bg-white/[0.08] px-1">{"{{entrega}}"}</code>
                    </p>
                    <label className="block text-sm text-white/70">
                      Assunto do email (opcional)
                      <input
                        value={deliveryEmailSubject}
                        onChange={(e) => setDeliveryEmailSubject(e.target.value)}
                        placeholder="Seu acesso chegou!"
                        maxLength={200}
                        className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-2.5"
                      />
                    </label>
                    <label className="block text-sm text-white/70">
                      Corpo do email (HTML opcional)
                      <textarea
                        value={deliveryEmailBody}
                        onChange={(e) => setDeliveryEmailBody(e.target.value)}
                        rows={6}
                        placeholder="<p>Olá {{nome}}, seu acesso ao {{produto}} chegou!</p>&#10;<p>{{entrega}}</p>"
                        className="mt-1 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-4 py-3 font-mono text-xs"
                      />
                      <span className="mt-1 block text-xs text-white/45">
                        Deixe em branco para usar o template padrão LaranjaPay.
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "previa" && (
          <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            {mode === "editar" && initial.slug ? (
              <div className="space-y-3">
                <p className="text-sm text-white/50">Prévia em tempo real do seu checkout</p>
                <div className="overflow-hidden rounded-2xl border border-white/[0.08]" style={{ height: 600 }}>
                  <iframe
                    src={`/pay/${initial.slug}`}
                    className="w-full h-full"
                    title="Prévia do checkout"
                    style={{ transform: "scale(0.85)", transformOrigin: "top center", width: "118%", height: "118%", marginLeft: "-9%" }}
                  />
                </div>
                <p className="flex items-center justify-center gap-1 text-xs text-white/45 text-center">
                  <Lightbulb className="h-3.5 w-3.5" /> Salve o link para ver as mudanças refletidas na prévia
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-white/50">Pré-visualização do layout</p>
                <CheckoutPreviewMock
                  template={checkoutTemplate}
                  title={title || "Título do produto"}
                  description={description || null}
                  primaryColor={primaryColor}
                  accentColor={accentColor}
                  bannerAssetId={bannerAssetId}
                  hasDelivery={hasDelivery}
                />
                <p className="text-xs text-white/45 text-center">
                  Salve o link para ver a prévia ao vivo com QR code real
                </p>
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => salvar.mutate()}
          disabled={salvar.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-60"
        >
          {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{" "}
          {mode === "novo" ? "Criar link" : "Salvar alterações"}
        </button>
      </div>

      {/* Preview ao vivo */}
      <div className="lg:sticky lg:top-20 h-fit rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
          Prévia do checkout
        </p>
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0906]">
          <div
            className="h-24"
            style={{
              background: bannerAssetId
                ? `center/cover url(/api/link-asset/${bannerAssetId})`
                : `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
            }}
          />
          <div className="space-y-3 p-5">
            <p className="text-lg font-bold text-white">{title || "Título do link"}</p>
            {description && <p className="text-sm text-white/50">{description}</p>}
            <p className="text-2xl font-bold" style={{ color: primaryColor }}>
              {priceMode === "fixed" && amount
                ? `R$ ${amount}`
                : priceMode === "open"
                  ? "Você escolhe"
                  : "—"}
            </p>
            <button
              className="w-full rounded-xl py-3 text-sm font-semibold text-white"
              style={{ background: primaryColor }}
            >
              Pagar com PIX
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CuponsTab({ linkId }: { linkId?: string }) {
  const qc = useQueryClient();
  const { data: cupons = [] } = useQuery({ queryKey: ["cupons"], queryFn: () => listarCuponsFn() });
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");

  const criar = useMutation({
    mutationFn: () =>
      criarCupomFn({
        data: {
          code,
          discountType: type,
          discountValue:
            type === "percent"
              ? Math.round(parseFloat(value) * 100)
              : Math.round(parseFloat(value.replace(",", ".")) * 100),
          paymentLinkId: linkId ?? null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cupons"] });
      setCode("");
      setValue("");
      toast.success("Cupom criado");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao criar cupom"),
  });
  const excluir = useMutation({
    mutationFn: (id: string) => excluirCupomFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cupons"] }),
  });

  return (
    <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="CÓDIGO"
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "percent")}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        >
          <option value="percent">%</option>
          <option value="fixed">R$</option>
        </select>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          placeholder={type === "percent" ? "10" : "5,00"}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        />
        <button
          onClick={() => criar.mutate()}
          disabled={!code || !value || criar.isPending}
          className="rounded-xl bg-gradient-brand px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          Adicionar
        </button>
      </div>
      <ul className="space-y-2">
        {cupons.map((c) => (
          <li
            key={c.id}
            className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-white/80"
          >
            <span>
              <b className="text-white">{c.code}</b> —{" "}
              {c.discountType === "percent"
                ? `${c.discountValue / 100}%`
                : `R$ ${(c.discountValue / 100).toFixed(2)}`}{" "}
              {c.redeemedCount > 0 && (
                <span className="text-white/45">· {c.redeemedCount} uso(s)</span>
              )}
            </span>
            <button
              onClick={() => excluir.mutate(c.id)}
              className="text-red-400 hover:underline"
            >
              Excluir
            </button>
          </li>
        ))}
        {cupons.length === 0 && (
          <li className="text-sm text-white/45">Nenhum cupom ainda.</li>
        )}
      </ul>
    </div>
  );
}

function CheckoutPreviewMock({
  template,
  title,
  description,
  primaryColor,
  accentColor,
  bannerAssetId,
  hasDelivery,
}: {
  template: "simples" | "creator" | "formal" | "completo";
  title: string;
  description: string | null;
  primaryColor: string;
  accentColor: string;
  bannerAssetId: string | null;
  hasDelivery: boolean;
}) {
  const banner = bannerAssetId
    ? `center/cover url(/api/link-asset/${bannerAssetId})`
    : `linear-gradient(135deg, ${primaryColor}, ${accentColor})`;

  if (template === "creator") {
    return (
      <div className="overflow-hidden rounded-2xl border border-border" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
        <div className="bg-[#0f0f0f] text-white">
          <div className="bg-[#1a1a1a] px-4 py-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-2xl font-bold text-white">
                {(title[0] ?? "C").toUpperCase()}
              </div>
              <div>
                <p className="text-base font-bold">@{title.toLowerCase().replace(/\s+/g, "_")}</p>
                {description && <p className="mt-1 text-xs text-gray-400">{description}</p>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="aspect-square rounded-lg bg-gray-800 relative overflow-hidden">
                <div className="h-full w-full bg-gradient-to-br from-gray-700 to-gray-900" />
              </div>
            ))}
          </div>
          <div className="px-4 pb-4">
            <div className="rounded-2xl bg-[#1a1a1a] p-4 space-y-2">
              <div className="h-4 w-3/4 rounded bg-gray-700" />
              <div className="flex gap-2">
                {["Básico", "Premium", "VIP"].map((l) => (
                  <div key={l} className="flex-1 rounded-xl border border-white/10 bg-[#1a1a1a] p-2 text-center text-xs text-gray-400">{l}</div>
                ))}
              </div>
              <div className="h-8 w-full rounded-xl bg-gradient-to-r from-purple-600 to-pink-600" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (template === "formal") {
    return (
      <div className="overflow-hidden rounded-2xl border border-border" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
        <div className="min-h-[300px] bg-gray-50">
          <div className="border-b border-gray-200 bg-white px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded" style={{ background: primaryColor }} />
              <span className="text-sm font-semibold text-gray-800">{title}</span>
            </div>
            <span className="rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">Seguro</span>
          </div>
          <div className="grid grid-cols-[1fr_180px] gap-4 p-4">
            <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
              <div className="h-3 w-2/3 rounded bg-gray-200" />
              <div className="h-8 w-full rounded-xl border border-gray-200 bg-gray-50" />
              <div className="h-8 w-full rounded-xl border border-gray-200 bg-gray-50" />
              <div className="h-10 w-full rounded-xl" style={{ background: "#1a1a1a" }} />
            </div>
            <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold text-gray-800">Seu Pedido</p>
              <div className="h-3 w-full rounded bg-gray-200" />
              <div className="h-3 w-2/3 rounded bg-gray-200" />
              <div className="border-t border-gray-100 pt-2">
                <div className="flex justify-between text-xs font-bold text-gray-900">
                  <span>Total</span>
                  <span>—</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (template === "completo") {
    return (
      <div className="overflow-hidden rounded-2xl border border-border" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
        <div className="min-h-[300px] bg-gray-50">
          <div className="border-b border-gray-200 bg-white px-4 py-2 flex items-center gap-2">
            <div className="h-6 w-6 rounded" style={{ background: primaryColor }} />
            <span className="text-sm font-semibold text-gray-800">{title}</span>
          </div>
          <div className="border-b border-gray-200 bg-white px-4 py-2">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              {["Carrinho", "Dados", "Pagamento", "Confirmação"].map((s, i) => (
                <span key={s} className={i === 2 ? "border-b border-gray-700 font-semibold text-gray-700" : ""}>{i > 0 && "→ "}{s}</span>
              ))}
            </div>
          </div>
          <div className="p-4 space-y-3">
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
              <div className="flex border-b border-gray-200">
                {[{ Icon: Zap, label: "PIX" }, { Icon: CreditCard, label: "Cartão" }, { Icon: FileText, label: "Boleto" }].map(({ Icon, label }, i) => (
                  <div key={label} className={`flex flex-1 items-center justify-center gap-1 py-2 text-center text-xs font-semibold ${i === 0 ? "border-b-2" : "text-gray-400"}`} style={i === 0 ? { borderColor: primaryColor, color: primaryColor } : {}}><Icon className="h-3 w-3" /> {label}</div>
                ))}
              </div>
              <div className="p-4 space-y-2">
                <div className="h-7 w-full rounded-xl border border-gray-200 bg-gray-50" />
                <div className="h-7 w-full rounded-xl border border-gray-200 bg-gray-50" />
                <div className="h-10 w-full rounded-xl" style={{ background: "#1a1a1a" }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // simples (default)
  return (
    <div className="overflow-hidden rounded-2xl border border-border shadow-elevated">
      <div className="h-20" style={{ background: banner }} />
      <div className="space-y-3 p-5">
        <p className="text-lg font-bold text-foreground">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        <div className="h-4 w-1/3 rounded" style={{ background: `${primaryColor}40` }} />
        <div className="space-y-2">
          <div className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50" />
          <div className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50" />
        </div>
        {hasDelivery && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><Mail className="h-3.5 w-3.5" /> Acesso enviado por email após pagamento</p>
        )}
        <button className="w-full rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primaryColor }}>
          Pagar com PIX
        </button>
      </div>
    </div>
  );
}
