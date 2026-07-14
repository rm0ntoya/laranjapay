import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

type PublicPageShellProps = {
  eyebrow: string
  eyebrowIcon: ReactNode
  title: string
  subtitle: string
  children: ReactNode
  /** Imagem lateral vertical (sticky), opcional — para páginas de texto longo. */
  sideBanner?: { src: string; alt: string }
}

export default function PublicPageShell({ eyebrow, eyebrowIcon, title, subtitle, children, sideBanner }: PublicPageShellProps) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050505] text-white">
      <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-[#ff6a00]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-[#ff8a3d]/10 blur-[120px]" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-white/50 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-7 w-7 rounded-lg" />
            <span className="text-[15px] font-medium tracking-tight">LaranjaPay</span>
          </Link>
        </div>

        <div className={sideBanner ? 'grid gap-8 lg:grid-cols-[1fr_280px]' : ''}>
          <div className="min-w-0">
            <header className="mb-8">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#ff8a3d]/25 bg-[#ff8a3d]/[0.06] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff8a3d]">
                {eyebrowIcon}
                {eyebrow}
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
              <p className="mt-2.5 text-[14.5px] text-white/50">{subtitle}</p>
            </header>

            {children}
          </div>

          {sideBanner && (
            <aside className="hidden lg:block">
              <div className="sticky top-12 overflow-hidden rounded-3xl border border-white/[0.08]">
                <img src={sideBanner.src} alt={sideBanner.alt} className="h-[520px] w-full object-cover object-top" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
              </div>
            </aside>
          )}
        </div>
      </div>
    </main>
  )
}
