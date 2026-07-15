import { ArrowDownLeft, ArrowUpRight, Receipt, Link2, ArrowDownRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTransfer } from '@/components/app/TransferModals'

type Acao = {
  label: string
  icon: LucideIcon
  tint: string
  to?: string
  onClick?: () => void
  disabled?: boolean
}

export default function AcoesRapidas({ onSacar, sacarDisabled }: { onSacar?: () => void; sacarDisabled?: boolean }) {
  const { openSend, openReceive } = useTransfer()

  const acoes: Acao[] = [
    { label: 'Receber', icon: ArrowDownLeft, tint: 'bg-emerald-500/15 text-emerald-400', onClick: openReceive },
    // "Enviar" é caso especial: no desktop navega pra /app/enviar (sem pop-up);
    // no mobile mantém o pop-up (useTransfer). Ver render abaixo.
    { label: 'Enviar', icon: ArrowUpRight, tint: 'btn-brand text-white' },
    { label: 'Cobrar', icon: Receipt, tint: 'bg-[#ff6a00]/15 text-[#ff8a3d]', to: '/app/cobrar-email' },
    { label: 'Link', icon: Link2, tint: 'bg-[#ffb566]/15 text-[#ffb566]', to: '/app/links' },
    { label: 'Sacar agora', icon: ArrowDownRight, tint: 'bg-emerald-500/15 text-emerald-400', onClick: onSacar, disabled: sacarDisabled },
  ]

  const cardCls =
    'group flex min-h-[104px] flex-col items-start justify-between gap-5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 text-left backdrop-blur-xl transition-transform hover:-translate-y-0.5 active:scale-[0.96]'

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {acoes.map((a) => {
        const Icon = a.icon
        const inner = (
          <>
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${a.tint}`}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-white">{a.label}</span>
          </>
        )

        if (a.label === 'Enviar') {
          return [
            // Mobile (<sm): abre o modal de envio
            <button key="Enviar-mobile" onClick={openSend} className={`${cardCls} flex sm:hidden`}>
              {inner}
            </button>,
            // Desktop (>=sm): navega direto pra tela de Enviar, sem pop-up
            <Link key="Enviar-desktop" to="/app/enviar" className={`${cardCls} hidden sm:flex`}>
              {inner}
            </Link>,
          ]
        }

        if (a.to) {
          return (
            <Link key={a.label} to={a.to} className={cardCls}>
              {inner}
            </Link>
          )
        }
        return (
          <button
            key={a.label}
            onClick={a.onClick}
            disabled={a.disabled}
            className={`${cardCls}${a.disabled ? ' cursor-not-allowed opacity-40' : ''}`}
          >
            {inner}
          </button>
        )
      })}
    </div>
  )
}
