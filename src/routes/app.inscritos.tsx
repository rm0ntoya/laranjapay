import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Users, Link2, MoreVertical, Copy, Send, RefreshCcw, Calendar } from "lucide-react";
import { listarInscritosFn, listarLinksComInscritosFn } from "@/lib/api/link-subscriber.functions";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { GlassStat } from "@/components/ui-pro/glass/GlassStat";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/inscritos")({
  head: () => ({ meta: [{ title: "Inscritos — LaranjaPay" }] }),
  component: InscritosPage,
});

type Inscrito = Awaited<ReturnType<typeof listarInscritosFn>>[number];

function iniciais(label: string) {
  const p = label.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p[1]?.[0] ?? "")).toUpperCase() || label.slice(0, 2).toUpperCase();
}

function InscritosPage() {
  const [selectedLinkId, setSelectedLinkId] = useState<string | undefined>();

  const { data: links = [] } = useQuery({
    queryKey: ["links-com-inscritos"],
    queryFn: () => listarLinksComInscritosFn(),
  });

  const { data: inscritos = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["inscritos", selectedLinkId],
    queryFn: () => listarInscritosFn({ data: { linkId: selectedLinkId } }),
  });

  const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));
  const linksComInscritos = links.filter((l) => Number(l.subscriberCount) > 0).length;

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success("E-mail copiado.");
    } catch {
      toast.error("Não foi possível copiar o e-mail.");
    }
  };

  const pillClass = (active: boolean) =>
    `flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
      active
        ? "border-[#ff8a3d]/40 bg-[#ff6a00]/[0.10] text-white"
        : "border-white/[0.08] text-white/70 hover:bg-white/[0.04]"
    }`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <SectionLabel>Sua audiência</SectionLabel>
        <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-white">Inscritos</h2>
        <p className="mt-1.5 text-sm text-white/55">
          Pessoas que clicaram em Seguir nos seus links de pagamento.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <GlassStat label="Total de inscritos" value={fmt(inscritos.length)} icon={<Users className="h-4 w-4" />} />
        <GlassStat label="Links com inscritos" value={String(linksComInscritos)} icon={<Link2 className="h-4 w-4" />} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        {/* Rail de filtro por link */}
        <GlassCard className="lg:sticky lg:top-20 lg:self-start">
          <SectionLabel className="mb-3">Filtrar por link</SectionLabel>
          <div className="space-y-2">
            <button onClick={() => setSelectedLinkId(undefined)} className={pillClass(!selectedLinkId)}>
              <span>Todos os links</span>
            </button>
            {links.map((l) => (
              <button key={l.id} onClick={() => setSelectedLinkId(l.id)} className={pillClass(selectedLinkId === l.id)}>
                <span className="truncate">{l.title}</span>
                <span className="shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-white/50">
                  {String(l.subscriberCount)}
                </span>
              </button>
            ))}
          </div>
        </GlassCard>

        {/* Lista de inscritos */}
        <GlassCard padded={false} className="overflow-hidden">
          {isError ? (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <p className="text-sm text-white/50">Não foi possível carregar os inscritos.</p>
              <button
                onClick={() => refetch()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#ff6a00] px-4 py-2 text-sm font-semibold text-white hover:bg-[#c24f00]"
              >
                <RefreshCcw className="h-4 w-4" /> Tentar novamente
              </button>
            </div>
          ) : isLoading ? (
            <div className="p-5">
              <SkeletonTableRows rows={6} columns={3} />
            </div>
          ) : inscritos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.04] text-white/25">
                <Users className="h-6 w-6" />
              </span>
              <p className="text-sm text-white/50">Nenhum inscrito ainda</p>
              <p className="max-w-xs text-[12.5px] text-white/35">
                Inscritos aparecem quando visitantes clicam em Seguir na página do seu link de pagamento.
              </p>
            </div>
          ) : (
            inscritos.map((i) => <InscritoRow key={i.id} inscrito={i} onCopy={() => copyEmail(i.email)} />)
          )}
        </GlassCard>
      </div>

      <Banner src="/images/links-banner.png" alt="Pintura em tons de laranja de uma multidão">
        <SectionLabel className="text-[#ff8a3d]">Construa audiência</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cada inscrito é um cliente recorrente</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Quem segue seu link recebe seus próximos lançamentos em primeira mão.
        </p>
      </Banner>
    </div>
  );
}

function InscritoRow({ inscrito, onCopy }: { inscrito: Inscrito; onCopy: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const label = inscrito.name ?? inscrito.email;

  return (
    <div className="group flex items-center gap-3.5 border-b border-white/[0.05] px-5 py-4 last:border-0 hover:bg-white/[0.02]">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-[12.5px] font-semibold text-white">
        {iniciais(label)}
      </span>
      <div className="min-w-0 flex-1">
        {inscrito.name && <p className="truncate text-[14px] font-medium text-white">{inscrito.name}</p>}
        <p className="truncate text-[12.5px] text-white/45">{inscrito.email}</p>
        <p className="mt-0.5 flex items-center gap-3 font-mono text-[11px] text-white/35">
          {inscrito.linkTitle && (
            <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" /> {inscrito.linkTitle}</span>
          )}
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3" /> {new Date(inscrito.createdAt).toLocaleDateString("pt-BR")}
          </span>
        </p>
      </div>

      <div className="relative shrink-0">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={`Ações para ${label}`}
          className="grid h-8 w-8 place-items-center rounded-lg text-white/40 opacity-0 transition-colors hover:bg-white/[0.06] hover:text-white group-hover:opacity-100"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-9 z-20 w-48 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0705] py-1 shadow-2xl">
              <button
                onClick={() => { setMenuOpen(false); onCopy(); }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-white/80 hover:bg-white/[0.05]"
              >
                <Copy className="h-3.5 w-3.5" /> Copiar e-mail
              </button>
              <a
                href={`mailto:${inscrito.email}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-white/80 hover:bg-white/[0.05]"
              >
                <Send className="h-3.5 w-3.5 text-[#ff8a3d]" /> Enviar e-mail
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
