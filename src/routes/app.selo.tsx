import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Copy, Download, Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/app/selo")({
  head: () => ({ meta: [{ title: "Selo LaranjaPay — LaranjaPay" }] }),
  component: Selo,
});

type Variant = "glass" | "solid" | "neon";

const VARIANTS: { id: Variant; label: string }[] = [
  { id: "glass", label: "Vidro fosco" },
  { id: "solid", label: "Laranja sólido" },
  { id: "neon", label: "Contorno neon" },
];

// Path fixo em /public (não passa pelo hash de build do Vite) — o selo é copiado pro
// site de OUTRA pessoa, então a imagem tem que resolver de qualquer domínio, pra
// sempre, sem depender do path com hash de um deploy específico (que muda a cada
// build). window.location.origin: funciona tanto local (localhost:PORT) quanto em
// prod (laranja.site) sem hardcodar domínio; guard de SSR pro primeiro render.
function iconAbsoluteUrl(): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://laranja.site";
  return `${origin}/laranjapay-icon.png`;
}

function badgeSvg(variant: Variant): string {
  const W = 280;
  const H = 72;
  const common = `xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"`;

  const mark = `
    <defs>
      <clipPath id="iconClip"><rect width="40" height="40" rx="12"/></clipPath>
    </defs>
    <g transform="translate(20,16)">
      <image href="${iconAbsoluteUrl()}" width="40" height="40" clip-path="url(#iconClip)" preserveAspectRatio="xMidYMid slice"/>
    </g>`;

  if (variant === "solid") {
    return `<svg ${common}>
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FF8A1F"/>
          <stop offset="100%" stop-color="#FF6A00"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" rx="20" fill="url(#g)"/>
      ${mark}
      <text x="76" y="32" font-family="Arial, sans-serif" font-size="11" letter-spacing="2" fill="#050505" opacity="0.7">ACEITO PAGAMENTOS</text>
      <text x="76" y="52" font-family="Arial, sans-serif" font-size="19" font-weight="700" fill="#050505">LaranjaPay</text>
    </svg>`;
  }

  if (variant === "neon") {
    return `<svg ${common}>
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FF8A1F"/>
          <stop offset="100%" stop-color="#FF6A00"/>
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      <rect width="${W}" height="${H}" rx="20" fill="#050505"/>
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="19" fill="none" stroke="#FF6A00" stroke-width="1.5" opacity="0.85" filter="url(#glow)"/>
      ${mark}
      <text x="76" y="32" font-family="Arial, sans-serif" font-size="11" letter-spacing="2" fill="#FF8A1F" opacity="0.85">ACEITO PAGAMENTOS</text>
      <text x="76" y="52" font-family="Arial, sans-serif" font-size="19" font-weight="700" fill="#ffffff">LaranjaPay</text>
    </svg>`;
  }

  // glass (default)
  return `<svg ${common}>
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FF8A1F"/>
        <stop offset="100%" stop-color="#FF6A00"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="20" fill="#0a0a0a" fill-opacity="0.55"/>
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="19" fill="none" stroke="#ffffff" stroke-opacity="0.12"/>
    ${mark}
    <text x="76" y="32" font-family="Arial, sans-serif" font-size="11" letter-spacing="2" fill="#ffffff" opacity="0.45">ACEITO PAGAMENTOS</text>
    <text x="76" y="52" font-family="Arial, sans-serif" font-size="19" font-weight="700" fill="#ffffff">LaranjaPay</text>
  </svg>`;
}

function Selo() {
  const [variant, setVariant] = useState<Variant>("glass");
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const svgMarkup = badgeSvg(variant);

  async function copyEmbed() {
    const embed = `<!-- Selo LaranjaPay -->\n<a href="https://laranja.site" target="_blank" rel="noopener">\n${svgMarkup}\n</a>`;
    await navigator.clipboard.writeText(embed);
    setCopied(true);
    toast.success("Código copiado! Cola no HTML do seu site.");
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadPng() {
    const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 3; // exporta em alta resolução
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `selo-laranjapay-${variant}.png`;
        a.click();
        URL.revokeObjectURL(a.href);
      }, "image/png");
    };
    img.src = url;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Selo LaranjaPay"
        subtitle="Um selo pra colar no seu site ou bio — mostra pra quem compra que você recebe com a LaranjaPay."
      />

      <GlassCard className="mt-6">
        <SectionLabel>Estilo</SectionLabel>
        <div className="mt-2 flex gap-2">
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariant(v.id)}
              className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                variant === v.id
                  ? "border-transparent bg-gradient-brand text-white shadow-soft"
                  : "border-white/[0.08] bg-white/[0.02] text-white/50 hover:text-white/80"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div
          ref={previewRef}
          className="mt-6 flex items-center justify-center rounded-2xl border border-white/[0.06] bg-[radial-gradient(circle_at_30%_20%,rgba(255,106,0,0.08),transparent_60%)] p-10"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button variant="brand" className="flex-1" onClick={copyEmbed}>
            {copied ? <Check /> : <Copy />}
            Copiar código de embed
          </Button>
          <Button variant="outline" className="flex-1" onClick={downloadPng}>
            <Download />
            Baixar PNG
          </Button>
        </div>
      </GlassCard>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-white/30">
        <Sparkles className="h-3.5 w-3.5" />
        100% gerado no seu navegador — nada é enviado pro servidor.
      </p>
    </div>
  );
}
