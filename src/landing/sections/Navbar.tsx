import { Link } from '@tanstack/react-router'
import { track } from "@/lib/analytics/client";
import GlassSurface from '../components/GlassSurface'
import ClientOnly from '../ClientOnly'

export default function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <div className="relative mx-auto flex max-w-[1720px] items-center justify-between overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0a0705]/70 px-5 py-3">
        <GlassSurface
          width="100%"
          height="100%"
          borderRadius={16}
          className="!absolute inset-0"
          brightness={35}
          opacity={0.25}
          blur={10}
          distortionScale={-25}
          greenOffset={2}
          blueOffset={4}
          backgroundOpacity={0.02}
        />
        <div className="relative z-10 flex items-center gap-6">
          <a href="#" className="flex items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-7 w-7 rounded-lg" />
            <span className="text-[17px] font-medium tracking-tight text-white">LaranjaPay</span>
          </a>
          <span className="text-white/20">/</span>
          <nav className="hidden items-center gap-6 md:flex">
            <a className="nav-link" href="#recursos">Docs</a>
            <a className="nav-link" href="#acao">Recursos</a>
            <a className="nav-link" href="#comece">Taxas</a>
            <a className="nav-link" href="/scripts">Scripts</a>
          </nav>
        </div>
        <div className="relative z-10 flex items-center gap-3">
          <Link
            to="/auth"
                onClick={() => track({ name: "cta_cadastro_click", params: { secao: "navbar" } })}
            className="btn-brand rounded-xl px-5 py-2.5 font-mono text-[12.5px] font-medium uppercase tracking-[0.12em] text-white"
          >
            Abrir Conta
          </Link>
          <span className="hidden items-center gap-2 rounded-xl border border-white/[0.08] px-4 py-2.5 font-mono text-[12.5px] uppercase tracking-[0.12em] text-white/70 sm:flex">
            Comunidade
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-white/50">soon</span>
          </span>
          <span className="hidden items-center gap-2 rounded-xl border border-white/[0.08] px-4 py-2.5 font-mono text-[12.5px] tracking-[0.08em] text-white/80 sm:flex">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />
            </svg>
            +2.4M PIX
          </span>
        </div>
      </div>
    </header>
  )
}
