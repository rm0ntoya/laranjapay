import { Zap, CreditCard, FileText, Mail } from "lucide-react";

/** Mock estático dos 4 modelos de checkout, usado antes de o link existir de fato (não
 *  há slug real ainda pra prévia ao vivo via iframe). Extraído de `LinkEditor.tsx`
 *  (versão pré-planos) — hoje o `LinkEditor` só edita links já criados (sempre tem
 *  slug real, ver `CliquesLink`/rota `app.links.$linkId.tsx`), então este mock ficou
 *  sem consumidor ativo; preservado aqui (não deletado) por já ter existido, caso o
 *  wizard de criação (Task 8) queira uma prévia visual antes de criar o link. */
export function CheckoutPreviewMock({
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
      <div className="overflow-hidden rounded-2xl border border-white/[0.08]" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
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
      <div className="overflow-hidden rounded-2xl border border-white/[0.08]" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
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
      <div className="overflow-hidden rounded-2xl border border-white/[0.08]" style={{ transform: "scale(0.75)", transformOrigin: "top center", width: "133%", marginLeft: "-16.5%" }}>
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
    <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
      <div className="h-20" style={{ background: banner }} />
      <div className="space-y-3 p-5">
        <p className="text-lg font-bold text-white">{title}</p>
        {description && <p className="text-sm text-white/50">{description}</p>}
        <div className="h-4 w-1/3 rounded" style={{ background: `${primaryColor}40` }} />
        <div className="space-y-2">
          <div className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03]" />
          <div className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03]" />
        </div>
        {hasDelivery && (
          <p className="flex items-center gap-1 text-xs text-white/45"><Mail className="h-3.5 w-3.5" /> Acesso enviado por email após pagamento</p>
        )}
        <button className="w-full rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primaryColor }}>
          Pagar com PIX
        </button>
      </div>
    </div>
  );
}
