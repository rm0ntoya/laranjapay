import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload, Loader2 } from "lucide-react";
import { uploadImgbbAssetFn } from "@/lib/api/link-asset.functions";
import type { WizardState } from "./types";
import type { WalletId } from "@/lib/payments/types";

/** Nomes de exibição — nunca expomos o provedor real ao usuário final. */
const WALLET_LABEL: Record<WalletId, string> = {
  onlyup: "PIX Principal",
  ggpix: "PIX Plus",
  asaas: "PIX Turbo",
};

// Só estes modelos de checkout renderizam a opção de boleto pro comprador
// (simples/creator não têm seletor de método). Boleto exige carteira asaas E um
// desses modelos — senão o toggle não teria efeito no checkout.
const BOLETO_TEMPLATES = ["formal", "completo"] as const;

export function StepRegras({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const previewFileRef = useRef<HTMLInputElement>(null);

  async function readFileAsBase64(file: File): Promise<string> {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res((fr.result as string).split(",")[1]);
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
  }

  function validateImageFile(file: File): string | null {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Use PNG, JPEG ou WebP";
    if (file.size > 1_048_576) return "Imagem acima de 1 MB";
    return null;
  }

  const handleAvatarFile = async (file: File) => {
    const err = validateImageFile(file);
    if (err) { toast.error(err); return; }
    setUploadingAvatar(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ avatarImageUrl: r.url });
      toast.success("Foto de perfil enviada");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePreviewFile = async (file: File) => {
    if (state.previewImageUrls.length >= 6) { toast.error("Máximo de 6 prévias"); return; }
    const err = validateImageFile(file);
    if (err) { toast.error(err); return; }
    setUploadingPreview(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ previewImageUrls: [...state.previewImageUrls, r.url] });
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploadingPreview(false);
    }
  };

  const templateSuportaBoleto = (BOLETO_TEMPLATES as readonly string[]).includes(state.checkoutTemplate ?? "");
  const boletoDisponivel = state.wallet === "asaas" && templateSuportaBoleto;

  const handleWalletChange = (w: WalletId) => {
    patch({ wallet: w, ...(w !== "asaas" ? { acceptsBoleto: false } : {}) });
  };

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
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ bannerImageUrl: r.url });
      toast.success("Banner enviado");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Preço / recebimento */}
      <div className="space-y-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Recebimento</p>

        <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#ff6a00]"
            checked={state.feeMode === "pass"}
            onChange={(e) => patch({ feeMode: e.target.checked ? "pass" : "absorb" })}
          />
          <span>
            <b>Repassar taxa ao cliente.</b> Ligado: o cliente paga a taxa por cima e você
            recebe o valor cheio. Desligado: a taxa sai do que você recebe.
          </span>
        </label>

        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Carteira de recebimento</p>
          <div className="flex flex-wrap gap-2">
            {(["onlyup", "ggpix", "asaas"] as WalletId[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => handleWalletChange(w)}
                className={`rounded-lg border px-3.5 py-2 text-[13px] font-medium transition-colors ${
                  state.wallet === w
                    ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06] text-white"
                    : "border-white/[0.08] text-white/55 hover:border-white/20 hover:text-white"
                }`}
              >
                {WALLET_LABEL[w]}
              </button>
            ))}
          </div>
        </div>

        {boletoDisponivel && (
          <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#ff6a00]"
              checked={state.acceptsBoleto}
              onChange={(e) => patch({ acceptsBoleto: e.target.checked })}
            />
            <span>
              <b>Aceitar pagamento por boleto.</b> O comprador poderá escolher pagar por
              boleto bancário além do PIX neste link.
            </span>
          </label>
        )}
        {state.wallet === "asaas" && !templateSuportaBoleto && (
          <p className="rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb566]">
            O boleto está disponível apenas nos modelos de checkout <b>Profissional</b> e{" "}
            <b>Multi-etapas</b> (passo Modelo). Troque o modelo para oferecer boleto neste link.
          </p>
        )}

        <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#ff6a00]"
            checked={state.acceptsCard}
            onChange={(e) => patch({ acceptsCard: e.target.checked })}
          />
          <span>
            <b>Aceitar cartão de crédito.</b> O comprador poderá pagar com cartão de crédito
            (à vista ou parcelado) além do PIX neste link.
          </span>
        </label>

        {state.acceptsCard && (
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Parcelamento máximo</span>
              <select
                value={state.maxInstallments}
                onChange={(e) => patch({ maxInstallments: parseInt(e.target.value, 10) })}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white outline-none focus:border-[#ff6a00]/50"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "1x (à vista)" : `${n}x`}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Sem juros até</span>
              <select
                value={state.maxInstallmentsNoInterest}
                onChange={(e) => patch({ maxInstallmentsNoInterest: Number(e.target.value) })}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white outline-none focus:border-[#ff6a00]/50"
              >
                {Array.from({ length: state.maxInstallments }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}x sem juros{n < state.maxInstallments ? ` (acima de ${n}x, juros pro comprador)` : " (todas sem juros)"}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Regras de acesso */}
      <div className="space-y-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Regras</p>

        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Validade (opcional)</span>
          <input
            type="date"
            value={state.expiresAt}
            onChange={(e) => patch({ expiresAt: e.target.value })}
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Limite de pagamentos (opcional)</span>
          <input
            value={state.maxUses}
            onChange={(e) => patch({ maxUses: e.target.value.replace(/\D/g, "") })}
            inputMode="numeric"
            placeholder="ilimitado"
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
          />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block" htmlFor="field-mode-name">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome</span>
            <select
              id="field-mode-name"
              aria-label="Nome"
              value={state.nameFieldMode}
              onChange={(e) => patch({ nameFieldMode: e.target.value as WizardState["nameFieldMode"] })}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            >
              <option value="off">Não coletar</option>
              <option value="optional">Opcional</option>
              <option value="required">Obrigatório</option>
            </select>
          </label>
          <label className="block" htmlFor="field-mode-email">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Email</span>
            <select
              id="field-mode-email"
              aria-label="Email"
              value={state.emailFieldMode}
              onChange={(e) => patch({ emailFieldMode: e.target.value as WizardState["emailFieldMode"] })}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            >
              <option value="off">Não coletar</option>
              <option value="optional">Opcional</option>
              <option value="required">Obrigatório</option>
            </select>
          </label>
          <label className="block" htmlFor="field-mode-cpf">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">CPF</span>
            <select
              id="field-mode-cpf"
              aria-label="CPF"
              value={state.cpfFieldMode}
              onChange={(e) => patch({ cpfFieldMode: e.target.value as WizardState["cpfFieldMode"] })}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            >
              <option value="off">Não coletar</option>
              <option value="optional">Opcional</option>
              <option value="required">Obrigatório</option>
            </select>
          </label>
        </div>
      </div>

      {/* Aparência */}
      <div className="space-y-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Aparência</p>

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
            {state.bannerImageUrl ? "Trocar banner" : "Enviar banner"}
          </button>
        </div>

        <div>
          <p className="text-sm font-medium text-white">Tema do checkout</p>
          <div className="mt-2 flex gap-2">
            {(["dark", "light"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => patch({ checkoutTheme: t })}
                className={`rounded-lg border px-3.5 py-2 text-[13px] font-medium transition-colors ${
                  state.checkoutTheme === t
                    ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06] text-white"
                    : "border-white/[0.08] text-white/55 hover:border-white/20 hover:text-white"
                }`}
              >
                {t === "dark" ? "Escuro" : "Claro"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Cor primária</span>
            <input
              type="color"
              value={state.primaryColor}
              onChange={(e) => patch({ primaryColor: e.target.value })}
              className="h-10 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-transparent"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Cor de destaque</span>
            <input
              type="color"
              value={state.accentColor}
              onChange={(e) => patch({ accentColor: e.target.value })}
              className="h-10 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-transparent"
            />
          </label>
        </div>

        {state.checkoutTemplate === "creator" && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Perfil da Vitrine</p>

            <div>
              <p className="text-sm font-medium text-white">Foto de perfil</p>
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => e.target.files?.[0] && handleAvatarFile(e.target.files[0])}
              />
              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                disabled={uploadingAvatar}
                className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20"
              >
                {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{" "}
                {state.avatarImageUrl ? "Trocar foto" : "Enviar foto"}
              </button>
            </div>

            <div>
              <p className="text-sm font-medium text-white">Prévias ({state.previewImageUrls.length}/6)</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {state.previewImageUrls.map((url, i) => (
                  <div key={url} className="relative h-16 w-16 overflow-hidden rounded-lg border border-white/[0.08]">
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => patch({ previewImageUrls: state.previewImageUrls.filter((_, idx) => idx !== i) })}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/70 px-1.5 text-[11px] text-white"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {state.previewImageUrls.length < 6 && (
                <>
                  <input
                    ref={previewFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) => e.target.files?.[0] && handlePreviewFile(e.target.files[0])}
                  />
                  <button
                    type="button"
                    onClick={() => previewFileRef.current?.click()}
                    disabled={uploadingPreview}
                    className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20"
                  >
                    {uploadingPreview ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Adicionar prévia
                  </button>
                </>
              )}
            </div>

            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome de exibição</span>
              <input
                value={state.vitrineDisplayName}
                onChange={(e) => patch({ vitrineDisplayName: e.target.value })}
                placeholder={state.title || "Nome que aparece no topo do checkout"}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nota (opcional)</span>
                <input
                  value={state.vitrineRatingLabel}
                  onChange={(e) => patch({ vitrineRatingLabel: e.target.value })}
                  placeholder="Ex.: 4.9 ★"
                  className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Contagem (opcional)</span>
                <input
                  value={state.vitrineContentLabel}
                  onChange={(e) => patch({ vitrineContentLabel: e.target.value })}
                  placeholder="Ex.: 62 conteúdos"
                  className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
