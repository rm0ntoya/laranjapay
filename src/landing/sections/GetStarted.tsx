import { useState } from 'react'
import Reveal from '../components/Reveal'

const command = `curl -X POST https://api.laranjapay.com/v2/transactions/cashin \\
  -H "Authorization: Bearer SEU_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 49.90, "description": "Pedido #1234"}'`

export default function GetStarted() {
  const [copied, setCopied] = useState(false)

  const copy = () => {
    navigator.clipboard.writeText(command).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section id="comece" className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <Reveal>
        <h2 className="text-center text-4xl font-medium tracking-tight text-white md:text-[54px]">
          Comece em segundos
        </h2>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="glass-card mx-auto mt-12 max-w-3xl rounded-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
            <span className="font-mono text-[13.5px] text-white/70">Requisição</span>
            <span className="rounded-lg border border-white/[0.08] px-3 py-1.5 font-mono text-[12px] text-white/50">
              shell
            </span>
          </div>
          <div className="flex items-start justify-between gap-4 px-6 py-7">
            <pre className="min-w-0 overflow-x-auto whitespace-pre font-mono text-[14px] leading-relaxed text-white/85">
              {command}
            </pre>
            <button
              onClick={copy}
              className="shrink-0 rounded-lg border border-white/[0.08] p-2.5 text-white/50 transition-colors hover:text-white"
              aria-label="Copiar comando"
            >
              {copied ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff8a3d" strokeWidth="2">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                </svg>
              )}
            </button>
          </div>
        </div>
        <p className="mt-6 text-center text-[14.5px] text-white/40">
          Uma requisição HTTP. Funciona com qualquer linguagem — sem SDK necessário.
        </p>
      </Reveal>
    </section>
  )
}
