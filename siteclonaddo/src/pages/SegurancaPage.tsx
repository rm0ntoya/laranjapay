import { useEffect, useRef, useState } from 'react'
import {
  ShieldCheck, ShieldAlert, KeyRound, Lock, Smartphone, UserCircle2, MessageCircle,
  Megaphone, LogOut, Copy, Check, Upload, X, AlertTriangle,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'

type TwoFaState = 'idle' | 'setup' | 'recovery' | 'disable'

const SECTIONS = [
  { id: 'senha', label: 'Senha' },
  { id: '2fa', label: 'Autenticação 2FA' },
  { id: 'pin', label: 'Chave de segurança' },
  { id: 'perfil', label: 'Perfil' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'privacidade', label: 'Privacidade' },
  { id: 'sessoes', label: 'Sessões' },
] as const

const RECOVERY_CODES = ['8F2K-91QX', 'A03P-77LM', 'D4RT-22ZC', 'K9YB-604E', 'M1QW-583J', 'P7ZX-119N', 'T5CV-846R', 'W2HD-370U']

function SectionCard({ id, title, icon: Icon, children }: { id: string; title: string; icon: typeof ShieldCheck; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
      <div className="mb-5 flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.05] text-[#ff8a3d]">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <h2 className="text-[15px] font-medium tracking-tight text-white">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-white/50">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13.5px] text-white outline-none transition-colors placeholder:text-white/25 focus:border-[#ff8a3d]/50"
      />
    </label>
  )
}

export default function SegurancaPage() {
  const [active, setActive] = useState<string>('senha')
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-15% 0px -70% 0px' },
    )
    Object.values(sectionRefs.current).forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [])

  // Senha
  const [senhaAtual, setSenhaAtual] = useState('')
  const [senhaNova, setSenhaNova] = useState('')

  // 2FA
  const [twoFaAtivo, setTwoFaAtivo] = useState(false)
  const [twoFaState, setTwoFaState] = useState<TwoFaState>('idle')
  const [tokenInput, setTokenInput] = useState('')
  const [secretCopied, setSecretCopied] = useState(false)
  const [codesCopied, setCodesCopied] = useState(false)
  const secret = 'JBSW Y3DP EHPK 3PXP'

  // PIN
  const [pinConfigurado, setPinConfigurado] = useState(true)
  const [pinAtual, setPinAtual] = useState('')
  const [pinNovo, setPinNovo] = useState('')
  const [pinConfirma, setPinConfirma] = useState('')

  // Perfil
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)

  // WhatsApp
  const [whatsapp, setWhatsapp] = useState('(11) 95202-9464')

  // Comunicados
  const [comunicados, setComunicados] = useState(true)

  // Sessões
  const [logoutModalOpen, setLogoutModalOpen] = useState(false)

  // KYC contest
  const kycStatus: 'approved' | 'rejected' = 'rejected'
  const [contestacao, setContestacao] = useState('')

  function confirmarToken() {
    if (tokenInput.length !== 6) return
    if (twoFaState === 'setup') {
      setTwoFaAtivo(true)
      setTwoFaState('recovery')
    } else if (twoFaState === 'disable') {
      setTwoFaAtivo(false)
      setTwoFaState('idle')
    }
    setTokenInput('')
  }

  return (
    <PainelShell title="Segurança">
      <div className="space-y-6">
        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/saque-banner.png"
            alt="Pintura em tons de laranja remetendo à proteção da conta"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sua conta, blindada</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Segurança em camadas</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Senha, autenticação em dois fatores, chave PIX e sessões — tudo sob seu controle.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
          {/* Section nav */}
          <nav className="hidden lg:block">
            <div className="sticky top-20 space-y-0.5 rounded-2xl border border-white/[0.06] bg-black/30 p-2">
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className={`block rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                    active === s.id ? 'bg-white/[0.06] text-white' : 'text-white/45 hover:text-white/75'
                  }`}
                >
                  {s.label}
                </a>
              ))}
            </div>
          </nav>

          <div className="space-y-6">
            {/* Status de segurança */}
            <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-b from-[#160c05] to-black p-6">
              <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Status de segurança</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
                  <ShieldCheck className="h-[18px] w-[18px] text-emerald-400" />
                  <div>
                    <p className="text-[13px] font-medium text-white">Documento verificado</p>
                    <p className="text-[11.5px] text-emerald-400">Concluído</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
                  <ShieldCheck className={`h-[18px] w-[18px] ${pinConfigurado ? 'text-emerald-400' : 'text-white/30'}`} />
                  <div>
                    <p className="text-[13px] font-medium text-white">Chave de segurança PIX</p>
                    <p className={`text-[11.5px] ${pinConfigurado ? 'text-emerald-400' : 'text-white/40'}`}>{pinConfigurado ? 'Concluído' : 'Pendente'}</p>
                  </div>
                </div>
              </div>

              {kycStatus === 'rejected' && (
                <div className="mt-4 rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-red-400" />
                    <p className="text-[13px] font-medium text-red-400">Verificação de documento recusada</p>
                  </div>
                  <p className="mb-3 text-[12.5px] text-white/50">Se você acredita que isso foi um engano, conte o que houve.</p>
                  <textarea
                    value={contestacao}
                    onChange={(e) => setContestacao(e.target.value)}
                    rows={3}
                    placeholder="Descreva o motivo da contestação (mín. 10 caracteres)"
                    className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13px] text-white outline-none placeholder:text-white/25 focus:border-[#ff8a3d]/50"
                  />
                  <button
                    disabled={contestacao.trim().length < 10}
                    className="btn-brand mt-3 rounded-xl px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40"
                  >
                    Enviar contestação
                  </button>
                </div>
              )}
            </section>

            <SectionCard id="senha" title="Alterar senha" icon={Lock}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Senha atual" type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} placeholder="••••••••" />
                <Field label="Nova senha (mín. 8 caracteres)" type="password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} placeholder="••••••••" />
              </div>
              <button disabled={!senhaAtual || senhaNova.length < 8} className="btn-brand mt-4 rounded-xl px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40">
                Salvar
              </button>
            </SectionCard>

            <SectionCard id="2fa" title="Autenticação em duas etapas" icon={KeyRound}>
              {twoFaState === 'idle' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${twoFaAtivo ? 'bg-emerald-400' : 'bg-white/20'}`} />
                    <p className="text-[13.5px] text-white/70">2FA está {twoFaAtivo ? <span className="font-medium text-emerald-400">ativo</span> : <span className="text-white/40">inativo</span>}</p>
                  </div>
                  <button
                    onClick={() => setTwoFaState(twoFaAtivo ? 'disable' : 'setup')}
                    className={`rounded-xl px-4 py-2 text-[13px] font-medium ${twoFaAtivo ? 'border border-red-500/25 text-red-400 hover:bg-red-500/10' : 'btn-brand text-white'}`}
                  >
                    {twoFaAtivo ? 'Desativar 2FA' : 'Ativar 2FA'}
                  </button>
                </div>
              )}

              {twoFaState === 'setup' && (
                <div className="space-y-4">
                  <p className="text-[13px] text-white/55">Escaneie o código com seu app autenticador (Google Authenticator, Authy) ou insira a chave manualmente.</p>
                  <div className="flex flex-col items-center gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-6 sm:flex-row sm:items-start">
                    <div className="grid h-36 w-36 shrink-0 grid-cols-8 gap-[3px] rounded-xl bg-white p-3">
                      {Array.from({ length: 64 }).map((_, i) => (
                        <span key={i} className={`rounded-[1px] ${(i * 37 + 13) % 5 === 0 || i % 9 === 0 ? 'bg-black' : 'bg-transparent'}`} />
                      ))}
                    </div>
                    <div className="flex-1 space-y-3">
                      <div>
                        <p className="mb-1 text-[12px] font-medium text-white/50">Chave secreta</p>
                        <button
                          onClick={() => { navigator.clipboard?.writeText(secret); setSecretCopied(true); setTimeout(() => setSecretCopied(false), 1500) }}
                          className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 font-mono text-[12.5px] text-white/80 hover:border-white/20"
                        >
                          {secret} {secretCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-white/40" />}
                        </button>
                      </div>
                      <div>
                        <p className="mb-1 text-[12px] font-medium text-white/50">Código de 6 dígitos</p>
                        <div className="flex gap-2">
                          <input
                            value={tokenInput}
                            onChange={(e) => setTokenInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="w-32 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-center font-mono text-[14px] tracking-[0.2em] text-white outline-none focus:border-[#ff8a3d]/50"
                          />
                          <button onClick={confirmarToken} disabled={tokenInput.length !== 6} className="btn-brand rounded-xl px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40">
                            Confirmar
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <button onClick={() => setTwoFaState('idle')} className="text-[12.5px] text-white/40 hover:text-white/70">Cancelar</button>
                </div>
              )}

              {twoFaState === 'recovery' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-[13px] text-emerald-400">
                    <ShieldCheck className="h-4 w-4" /> 2FA ativado com sucesso
                  </div>
                  <p className="text-[13px] text-white/55">Guarde estes códigos de recuperação. Cada um pode ser usado uma vez, caso você perca acesso ao seu app autenticador.</p>
                  <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 font-mono text-[13px] text-white/80 sm:grid-cols-4">
                    {RECOVERY_CODES.map((c) => <span key={c}>{c}</span>)}
                  </div>
                  <button
                    onClick={() => { navigator.clipboard?.writeText(RECOVERY_CODES.join('\n')); setCodesCopied(true); setTimeout(() => setCodesCopied(false), 1500) }}
                    className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] px-3.5 py-2 text-[12.5px] font-medium text-white/70 hover:border-white/20"
                  >
                    {codesCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copiar todos
                  </button>
                  <button onClick={() => setTwoFaState('idle')} className="btn-brand block rounded-xl px-4 py-2 text-[13px] font-medium text-white">Concluir</button>
                </div>
              )}

              {twoFaState === 'disable' && (
                <div className="space-y-3">
                  <p className="text-[13px] text-white/55">Insira um código do seu app autenticador para desativar o 2FA.</p>
                  <div className="flex gap-2">
                    <input
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-32 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-center font-mono text-[14px] tracking-[0.2em] text-white outline-none focus:border-red-400/50"
                    />
                    <button onClick={confirmarToken} disabled={tokenInput.length !== 6} className="rounded-xl border border-red-500/25 px-4 py-2 text-[13px] font-medium text-red-400 disabled:opacity-40 hover:bg-red-500/10">
                      Desativar
                    </button>
                  </div>
                  <button onClick={() => setTwoFaState('idle')} className="text-[12.5px] text-white/40 hover:text-white/70">Cancelar</button>
                </div>
              )}
            </SectionCard>

            <SectionCard id="pin" title="Chave de segurança PIX" icon={Lock}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {pinConfigurado && (
                  <Field label="Chave atual" type="password" inputMode="numeric" maxLength={6} value={pinAtual} onChange={(e) => setPinAtual(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
                )}
                <Field label="Nova chave (6 dígitos)" type="password" inputMode="numeric" maxLength={6} value={pinNovo} onChange={(e) => setPinNovo(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
                <Field label="Confirmar chave" type="password" inputMode="numeric" maxLength={6} value={pinConfirma} onChange={(e) => setPinConfirma(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
              </div>
              <button
                onClick={() => setPinConfigurado(true)}
                disabled={pinNovo.length !== 6 || pinNovo !== pinConfirma}
                className="btn-brand mt-4 rounded-xl px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40"
              >
                Salvar
              </button>
            </SectionCard>

            <SectionCard id="perfil" title="Foto de perfil" icon={UserCircle2}>
              <div className="flex items-center gap-5">
                <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-lg font-semibold text-white">
                  {avatarPreview ? <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" /> : 'RP'}
                </span>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.08] px-4 py-2.5 text-[13px] font-medium text-white/75 hover:border-white/20">
                  <Upload className="h-4 w-4" /> Enviar imagem
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) setAvatarPreview(URL.createObjectURL(file))
                    }}
                  />
                </label>
              </div>
            </SectionCard>

            <SectionCard id="whatsapp" title="WhatsApp" icon={Smartphone}>
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Número" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                <button className="btn-brand rounded-xl px-4 py-2.5 text-[13px] font-medium text-white">Salvar</button>
              </div>
            </SectionCard>

            <SectionCard id="privacidade" title="Comunicados da LaranjaPay" icon={Megaphone}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13.5px] text-white">Receber novidades por WhatsApp e e-mail</p>
                  <p className="text-[12px] text-white/40">Promoções, atualizações de produto e dicas de venda.</p>
                </div>
                <button
                  onClick={() => setComunicados((v) => !v)}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${comunicados ? 'bg-[#ff6a00]' : 'bg-white/15'}`}
                >
                  <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-transform ${comunicados ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>
            </SectionCard>

            <SectionCard id="sessoes" title="Sessões" icon={MessageCircle}>
              <p className="mb-4 text-[13px] text-white/55">Encerre todas as sessões ativas em outros dispositivos. Você precisará entrar novamente em todos eles.</p>
              <button
                onClick={() => setLogoutModalOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-red-500/25 px-4 py-2.5 text-[13px] font-medium text-red-400 hover:bg-red-500/10"
              >
                <LogOut className="h-4 w-4" /> Sair de todos os dispositivos
              </button>
            </SectionCard>
          </div>
        </div>
      </div>

      {logoutModalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6">
            <div className="mb-3 flex items-center gap-2.5 text-red-400">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-[15px] font-medium text-white">Sair de todos os dispositivos?</h3>
            </div>
            <p className="mb-5 text-[13px] text-white/55">Todas as sessões ativas serão encerradas, inclusive a atual.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setLogoutModalOpen(false)} className="rounded-xl px-4 py-2 text-[13px] font-medium text-white/60 hover:bg-white/[0.05]">Cancelar</button>
              <button onClick={() => setLogoutModalOpen(false)} className="flex items-center gap-1.5 rounded-xl bg-red-500/90 px-4 py-2 text-[13px] font-medium text-white hover:bg-red-500">
                <X className="h-3.5 w-3.5" /> Sair de tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </PainelShell>
  )
}
