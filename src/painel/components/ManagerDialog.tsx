import { AnimatePresence, motion } from 'motion/react'
import { Headset, Clock, MessageCircle, ArrowLeftRight, X } from 'lucide-react'

const gerente = {
  nome: 'Ruan Pablo',
  cargo: 'Gerente de contas',
  horario: 'Segunda a sexta, 9h às 18h',
  whatsapp: '5511952029464',
}

export default function ManagerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0a0705] p-6"
          >
            <button
              onClick={onClose}
              aria-label="Fechar"
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-[18px] w-[18px]" />
            </button>

            <h2 className="text-lg font-medium tracking-tight text-white">Fale com seu gerente</h2>
            <p className="mt-1 text-[13px] text-white/50">Entre em contato com seu gerente de contas.</p>

            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-black/30 p-4">
              <div className="relative shrink-0">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white">
                  <Headset className="h-6 w-6" />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#0a0705] bg-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-semibold text-white">{gerente.nome}</p>
                <p className="text-[12.5px] text-white/50">{gerente.cargo}</p>
                <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-white/40">
                  <Clock className="h-3 w-3" /> {gerente.horario}
                </p>
              </div>
            </div>

            <p className="mb-2 mt-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/35">Contato</p>
            <a
              href={`https://wa.me/${gerente.whatsapp}?text=${encodeURIComponent('Olá! Preciso de ajuda com minha conta LaranjaPay.')}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff6a00] to-[#ff8a3d] py-3 text-[14px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(255,106,0,0.6)] transition-transform active:scale-[0.98]"
            >
              <MessageCircle className="h-[18px] w-[18px]" /> Conversar no WhatsApp
            </a>

            <button className="mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-[12.5px] font-medium text-white/40 transition-colors hover:text-white/70">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Trocar de gerente
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
