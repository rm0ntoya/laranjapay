import type { LucideIcon } from 'lucide-react'

export default function BannerAlerta({
  icon: Icon,
  titulo,
  texto,
  cta,
}: {
  icon: LucideIcon
  titulo: string
  texto: string
  cta: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#ffb566]/20 bg-[#ffb566]/[0.06] px-5 py-4 backdrop-blur-xl">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ffb566]/15 text-[#ffb566]">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">{titulo}</p>
        <p className="text-[13px] text-white/55">{texto}</p>
      </div>
      <button className="shrink-0 rounded-xl border border-white/[0.14] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.08em] text-white/85 transition-[color,border-color,transform] duration-150 hover:border-white/[0.3] hover:text-white active:scale-[0.96]">
        {cta}
      </button>
    </div>
  )
}
