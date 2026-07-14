import { useEffect, useState } from 'react'
import { MessageCircle, Smartphone, QrCode, CheckCircle2, Bell, Clock, ShieldCheck } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'

type Status = 'disconnected' | 'connecting' | 'connected'

const PASSOS = [
  { id: 'conectar', label: 'Conectar' },
  { id: 'escanear', label: 'Escanear' },
  { id: 'conectado', label: 'Conectado' },
]

function stepIndex(status: Status) {
  if (status === 'disconnected') return 0
  if (status === 'connecting') return 1
  return 2
}

function QrPattern() {
  const cells = Array.from({ length: 49 }, (_, i) => i)
  const filled = new Set([
    0, 1, 2, 3, 4, 5, 6, 7, 13, 14, 20, 21, 27, 28, 34, 35, 42, 43, 44, 45, 46, 47, 48,
    8, 12, 15, 19, 22, 26, 29, 33, 36, 41,
    16, 17, 18, 23, 25, 30, 31, 32,
    9, 39, 24, 37,
  ])
  return (
    <div className="grid grid-cols-7 gap-1 rounded-xl bg-white p-3">
      {cells.map((c) => (
        <span key={c} className={`aspect-square rounded-[2px] ${filled.has(c) ? 'bg-[#050505]' : 'bg-white'}`} />
      ))}
    </div>
  )
}

const BENEFICIOS = [
  { icone: Bell, titulo: 'Lembretes automáticos', desc: 'Cobranças pendentes são lembradas sozinhas por WhatsApp.' },
  { icone: MessageCircle, titulo: 'Cobrar por WhatsApp', desc: 'Envie cobranças PIX direto na conversa com o cliente.' },
  { icone: ShieldCheck, titulo: 'Conexão criptografada', desc: 'Seu número nunca é exposto — só a LaranjaPay envia mensagens.' },
]

export default function MeuWhatsAppPage() {
  const [status, setStatus] = useState<Status>('disconnected')
  const phoneDisplay = '+55 11 95202-9464'

  useEffect(() => {
    if (status !== 'connecting') return
    const t = setTimeout(() => setStatus('connected'), 4000)
    return () => clearTimeout(t)
  }, [status])

  const idx = stepIndex(status)

  return (
    <PainelShell title="Meu WhatsApp">
      <div className="mx-auto max-w-6xl space-y-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Integração</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Meu WhatsApp</h2>
          <p className="mt-1.5 max-w-2xl text-sm text-white/55">
            Conecte seu número pra usar Cobrar por WhatsApp e Lembretes automáticos direto na conversa com seus clientes.
          </p>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/whatsapp-banner.png"
            alt="Pintura em tons de laranja remetendo a comunicação e conexão"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sempre por perto</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Seu cliente já está no WhatsApp</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Cobre, lembre e receba sem sair da conversa que ele já usa todo dia.
            </p>
          </div>
        </div>

        {/* Stepper horizontal */}
        <div className="flex items-center justify-center gap-2 sm:gap-4">
          {PASSOS.map((p, i) => (
            <div key={p.id} className="flex items-center gap-2 sm:gap-4">
              <div className="flex flex-col items-center gap-2">
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full border-2 text-xs font-semibold transition-colors ${
                    i < idx
                      ? 'border-[#ff8a3d] bg-[#ff6a00] text-white'
                      : i === idx
                        ? 'border-[#ff8a3d] bg-[#ff6a00]/15 text-[#ff8a3d]'
                        : 'border-white/[0.12] bg-white/[0.03] text-white/30'
                  }`}
                >
                  {i < idx ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`font-mono text-[10.5px] uppercase tracking-[0.1em] ${i <= idx ? 'text-white/70' : 'text-white/30'}`}>
                  {p.label}
                </span>
              </div>
              {i < PASSOS.length - 1 && (
                <span className={`mb-5 h-px w-10 sm:w-20 ${i < idx ? 'bg-[#ff8a3d]/60' : 'bg-white/[0.08]'}`} />
              )}
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Card de pareamento */}
          <section className="flex flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-gradient-to-b from-black/40 to-[#160c05]/60 p-8 text-center backdrop-blur-xl">
            {status === 'disconnected' && (
              <>
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_30px_-5px_rgba(255,106,0,0.6)]">
                  <MessageCircle className="h-7 w-7" />
                </span>
                <h3 className="mt-5 text-lg font-medium text-white">Nenhum WhatsApp conectado</h3>
                <p className="mt-1.5 max-w-xs text-[13.5px] text-white/50">
                  Conecte seu número pra ativar cobranças e lembretes automáticos por WhatsApp.
                </p>
                <button
                  onClick={() => setStatus('connecting')}
                  className="btn-brand mt-6 flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-semibold text-white"
                >
                  <Smartphone className="h-4 w-4" /> Conectar meu WhatsApp
                </button>
              </>
            )}

            {status === 'connecting' && (
              <>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-0 -m-3 animate-pulse rounded-2xl bg-[#ff6a00]/20 blur-xl" />
                  <div className="relative w-44">
                    <QrPattern />
                  </div>
                </div>
                <h3 className="mt-5 flex items-center gap-2 text-sm font-medium text-white">
                  <QrCode className="h-4 w-4 text-[#ff8a3d]" /> Aguardando leitura do QR Code
                </h3>
                <ol className="mt-3 space-y-1 text-left text-[12.5px] text-white/50">
                  <li>1. Abra o WhatsApp no seu celular</li>
                  <li>2. Toque em Configurações → Aparelhos conectados</li>
                  <li>3. Toque em Conectar aparelho e aponte pro QR acima</li>
                </ol>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] text-white/35">
                  <Clock className="h-3 w-3 animate-pulse" /> Atualizando automaticamente...
                </span>
              </>
            )}

            {status === 'connected' && (
              <>
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="h-7 w-7" />
                </span>
                <h3 className="mt-5 text-lg font-medium text-white">WhatsApp conectado</h3>
                <p className="mt-1.5 font-mono text-sm text-white/60">{phoneDisplay}</p>
                <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Conectado
                </span>
                <button
                  onClick={() => setStatus('disconnected')}
                  className="mt-6 h-11 rounded-xl border border-white/[0.1] px-6 text-sm font-medium text-white/70 transition-colors hover:border-red-500/40 hover:text-red-400"
                >
                  Desconectar
                </button>
              </>
            )}
          </section>

          {/* Sidebar benefícios */}
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h3 className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Pra que serve</h3>
            <div className="space-y-4">
              {BENEFICIOS.map((b) => (
                <div key={b.titulo} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#ff6a00]/10 text-[#ff8a3d]">
                    <b.icone className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-medium text-white/85">{b.titulo}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">{b.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </PainelShell>
  )
}
