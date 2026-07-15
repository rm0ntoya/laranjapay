import { Link } from '@tanstack/react-router'
import TextPressure from '../components/TextPressure'
import ClientOnly from '../ClientOnly'

export default function Footer() {
  return (
    <footer className="border-t border-white/[0.05]">
      <div className="mx-auto h-28 max-w-[1720px] px-6 opacity-20 lg:px-14 lg:h-36">
        <ClientOnly>
          <TextPressure
            text="LaranjaPay"
            flex
            alpha={false}
            stroke={false}
            width
            weight
            italic
            textColor="#ffffff"
            minFontSize={36}
          />
        </ClientOnly>
      </div>
      <div className="mx-auto flex max-w-[1720px] flex-col gap-12 px-6 py-16 md:flex-row md:justify-between lg:px-14">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-8 w-8 rounded-lg" />
            <span className="text-lg font-medium text-white">LaranjaPay</span>
          </div>
          <p className="mt-4 max-w-xs text-[14.5px] text-white/45">
            Pagamentos instantâneos para o Brasil.
          </p>
        </div>
        <div className="flex gap-20">
          <div>
            <div className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-white/35">
              Produto
            </div>
            <ul className="mt-4 space-y-2.5 text-[14.5px] text-white/60">
              <li><a href="#recursos" className="transition-colors hover:text-white">Recursos</a></li>
              <li><a href="#comece" className="transition-colors hover:text-white">Taxas</a></li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-white/35">
              Comunidade
            </div>
            <ul className="mt-4 space-y-2.5 text-[14.5px] text-white/60">
              <li><a href="#" className="transition-colors hover:text-white">Instagram</a></li>
              <li><a href="#" className="transition-colors hover:text-white">WhatsApp</a></li>
              <li><a href="#" className="transition-colors hover:text-white">Suporte</a></li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[11.5px] uppercase tracking-[0.16em] text-white/35">
              Legal
            </div>
            <ul className="mt-4 space-y-2.5 text-[14.5px] text-white/60">
              <li><Link to="/docs" className="transition-colors hover:text-white">Documentação da API</Link></li>
              <li><Link to="/termos" className="transition-colors hover:text-white">Termos de Uso</Link></li>
              <li><Link to="/privacidade" className="transition-colors hover:text-white">Privacidade</Link></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="mx-auto flex max-w-[1720px] flex-col gap-2 border-t border-white/[0.05] px-6 py-6 font-mono text-[12.5px] text-white/35 md:flex-row md:justify-between lg:px-14">
        <span>Feito com 🧡 no Brasil</span>
        <span>
          © 2026 LaranjaPay · <Link to="/termos" className="transition-colors hover:text-white">Termos</Link>
        </span>
      </div>
    </footer>
  )
}
