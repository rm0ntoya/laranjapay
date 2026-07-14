import { useMemo, useState } from 'react'
import {
  Users, Link2, Calendar, MoreVertical, Copy, Check, Mail, Inbox,
} from 'lucide-react'

import PainelShell from '../components/painel/PainelShell'

type Inscrito = {
  id: string
  name?: string
  email: string
  linkId: string
  createdAt: string
}

type LinkResumo = {
  id: string
  title: string
}

const LINKS: LinkResumo[] = [
  { id: 'lnk-creator', title: 'Assinatura Creator Pro' },
  { id: 'lnk-ebook', title: 'E-book: Renda com PIX' },
  { id: 'lnk-mentoria', title: 'Mentoria 1:1 — Julho' },
  { id: 'lnk-comunidade', title: 'Comunidade VIP Telegram' },
  { id: 'lnk-curso', title: 'Curso Completo de Vendas' },
]

const INSCRITOS: Inscrito[] = [
  { id: 'i1', name: 'Marina Alves', email: 'marina.alves@gmail.com', linkId: 'lnk-creator', createdAt: '2026-07-13T20:10:00Z' },
  { id: 'i2', name: 'Bruno Ferreira', email: 'bruno.f@hotmail.com', linkId: 'lnk-creator', createdAt: '2026-07-13T18:44:00Z' },
  { id: 'i3', email: 'contato.rafaela@outlook.com', linkId: 'lnk-ebook', createdAt: '2026-07-13T15:02:00Z' },
  { id: 'i4', name: 'Diego Souza', email: 'diego.souza99@gmail.com', linkId: 'lnk-mentoria', createdAt: '2026-07-13T11:37:00Z' },
  { id: 'i5', name: 'Camila Rocha', email: 'camila.rocha@gmail.com', linkId: 'lnk-creator', createdAt: '2026-07-12T22:15:00Z' },
  { id: 'i6', name: 'Thiago Lima', email: 'thiagolima@icloud.com', linkId: 'lnk-comunidade', createdAt: '2026-07-12T19:50:00Z' },
  { id: 'i7', email: 'juliana.pereira@gmail.com', linkId: 'lnk-comunidade', createdAt: '2026-07-12T14:20:00Z' },
  { id: 'i8', name: 'Felipe Martins', email: 'felipe.martins@yahoo.com', linkId: 'lnk-curso', createdAt: '2026-07-11T22:08:00Z' },
  { id: 'i9', name: 'Larissa Nunes', email: 'larissa.nunes@gmail.com', linkId: 'lnk-ebook', createdAt: '2026-07-11T16:33:00Z' },
  { id: 'i10', name: 'André Costa', email: 'andre.costa@gmail.com', linkId: 'lnk-creator', createdAt: '2026-07-11T10:12:00Z' },
  { id: 'i11', email: 'patricia.gomes@hotmail.com', linkId: 'lnk-curso', createdAt: '2026-07-10T21:44:00Z' },
  { id: 'i12', name: 'Vinícius Barros', email: 'vinicius.barros@gmail.com', linkId: 'lnk-mentoria', createdAt: '2026-07-10T13:29:00Z' },
  { id: 'i13', name: 'Beatriz Cardoso', email: 'bia.cardoso@gmail.com', linkId: 'lnk-comunidade', createdAt: '2026-07-09T19:05:00Z' },
  { id: 'i14', name: 'Rodrigo Nascimento', email: 'rodrigo.nasc@outlook.com', linkId: 'lnk-curso', createdAt: '2026-07-09T09:47:00Z' },
]

function formatData(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
}

function iniciais(nome: string) {
  const parts = nome.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function RowActions({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="grid h-8 w-8 place-items-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
        aria-label="Ações"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-9 z-20 w-52 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0d0906] p-1 shadow-2xl">
            <button
              onClick={() => {
                navigator.clipboard.writeText(email)
                setCopied(true)
                setOpen(false)
                setTimeout(() => setCopied(false), 1500)
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-white/75 hover:bg-white/[0.06] hover:text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              Copiar e-mail
            </button>
            <a
              href={`mailto:${email}`}
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-white/75 hover:bg-white/[0.06] hover:text-white"
            >
              <Mail className="h-3.5 w-3.5" />
              Enviar e-mail
            </a>
          </div>
        </>
      )}
    </div>
  )
}

export default function InscritosPage() {
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null)

  const linksComContagem = useMemo(
    () => LINKS.map((l) => ({ ...l, subscriberCount: INSCRITOS.filter((i) => i.linkId === l.id).length })),
    [],
  )

  const filtrados = useMemo(
    () => (selectedLinkId ? INSCRITOS.filter((i) => i.linkId === selectedLinkId) : INSCRITOS),
    [selectedLinkId],
  )

  const totalInscritos = INSCRITOS.length
  const linksComInscritos = linksComContagem.filter((l) => l.subscriberCount > 0).length

  return (
    <PainelShell title="Inscritos">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Comunidade</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Inscritos</h2>
          <p className="mt-1.5 text-sm text-white/55">
            Todo mundo que se inscreveu em um dos seus links de pagamento, num só lugar.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/12 text-[#ff8a3d]">
              <Users className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-white/40">Total de inscritos</p>
              <p className="text-xl font-semibold tabular-nums text-white">{totalInscritos}</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/12 text-[#ff8a3d]">
              <Link2 className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-white/40">Links com inscritos</p>
              <p className="text-xl font-semibold tabular-nums text-white">{linksComInscritos}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
          {/* Filter rail */}
          <aside className="lg:sticky lg:top-24 space-y-1.5 rounded-3xl border border-white/[0.08] bg-black/40 p-3 backdrop-blur-xl">
            <p className="px-2 pb-1 pt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white/35">Filtrar por link</p>
            <button
              onClick={() => setSelectedLinkId(null)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors ${
                selectedLinkId === null ? 'bg-[#ff6a00]/15 text-[#ff8a3d]' : 'text-white/60 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              Todos os links
              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] tabular-nums">{totalInscritos}</span>
            </button>
            {linksComContagem.map((l) => (
              <button
                key={l.id}
                onClick={() => setSelectedLinkId(l.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors ${
                  selectedLinkId === l.id ? 'bg-[#ff6a00]/15 text-[#ff8a3d]' : 'text-white/60 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span className="truncate">{l.title}</span>
                <span className="shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] tabular-nums">{l.subscriberCount}</span>
              </button>
            ))}
          </aside>

          {/* Table */}
          <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-black/40 backdrop-blur-xl">
            {filtrados.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.05] text-white/25">
                  <Inbox className="h-6 w-6" />
                </span>
                <p className="text-sm font-medium text-white/50">Nenhum inscrito ainda</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] text-left font-mono text-[10.5px] uppercase tracking-[0.1em] text-white/35">
                    <th className="px-5 py-3.5 font-medium">Inscrito</th>
                    <th className="px-5 py-3.5 font-medium">Link</th>
                    <th className="px-5 py-3.5 font-medium">Inscrito em</th>
                    <th className="w-12 px-5 py-3.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filtrados.map((i) => {
                    const link = LINKS.find((l) => l.id === i.linkId)
                    return (
                      <tr key={i.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-[11px] font-semibold text-white">
                              {i.name ? iniciais(i.name) : i.email[0]?.toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-medium text-white">{i.name ?? i.email}</p>
                              {i.name && <p className="truncate text-[12px] text-white/40">{i.email}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5 text-[13px] text-white/60">
                            <Link2 className="h-3.5 w-3.5 shrink-0 text-white/30" />
                            <span className="truncate">{link?.title}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5 text-[13px] text-white/50">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-white/30" />
                            {formatData(i.createdAt)}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <RowActions email={i.email} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/links-banner.png"
            alt="Pintura em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sua audiência</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cada inscrito é uma porta aberta</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Acompanhe quem entrou pelos seus links e fale direto com eles quando quiser.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}
