import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import GradientBlinds from '../components/GradientBlinds'

type Tab = 'entrar' | 'cadastrar'

const inputCls =
  'w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-3 text-[14.5px] text-white placeholder-white/25 outline-none transition-colors focus:border-[#ff6a00]/50'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">{label}</span>
      {children}
    </label>
  )
}

function LoginForm() {
  const onSubmit = (e: FormEvent) => e.preventDefault()
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="E-mail, usuário ou CPF">
        <input className={inputCls} type="text" autoComplete="username" placeholder="voce@email.com" />
      </Field>
      <Field label="Senha">
        <input className={inputCls} type="password" autoComplete="current-password" placeholder="••••••••" />
      </Field>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[13px] text-white/50">
          <input type="checkbox" className="h-3.5 w-3.5 rounded border-white/20 bg-transparent accent-[#ff6a00]" />
          Manter conectado
        </label>
        <a href="#" className="text-[13px] text-white/50 transition-colors hover:text-white">
          Esqueci minha senha
        </a>
      </div>
      <button
        type="submit"
        className="btn-brand w-full rounded-xl py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white"
      >
        Entrar
      </button>
    </form>
  )
}

function SignupForm() {
  const onSubmit = (e: FormEvent) => e.preventDefault()
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Nome completo">
          <input className={inputCls} type="text" autoComplete="name" placeholder="Seu nome" />
        </Field>
        <Field label="Usuário">
          <input className={inputCls} type="text" autoComplete="username" placeholder="seuusuario" />
        </Field>
      </div>
      <Field label="E-mail">
        <input className={inputCls} type="email" autoComplete="email" placeholder="voce@email.com" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="CPF">
          <input className={inputCls} type="text" inputMode="numeric" placeholder="000.000.000-00" />
        </Field>
        <Field label="WhatsApp">
          <input className={inputCls} type="tel" autoComplete="tel" placeholder="(11) 90000-0000" />
        </Field>
      </div>
      <Field label="Senha">
        <input className={inputCls} type="password" autoComplete="new-password" placeholder="mínimo 8 caracteres" />
      </Field>
      <label className="flex items-start gap-2.5 text-[13px] leading-snug text-white/50">
        <input
          type="checkbox"
          required
          className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-white/20 bg-transparent accent-[#ff6a00]"
        />
        Li e aceito os{' '}
        <a href="#" className="text-white/70 underline underline-offset-2 hover:text-white">
          Termos de Uso
        </a>{' '}
        e a{' '}
        <a href="#" className="text-white/70 underline underline-offset-2 hover:text-white">
          Política de Privacidade
        </a>
      </label>
      <button
        type="submit"
        className="btn-brand w-full rounded-xl py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white"
      >
        Criar conta
      </button>
    </form>
  )
}

export default function AuthPage() {
  const [tab, setTab] = useState<Tab>('cadastrar')

  return (
    <div className="grid min-h-screen bg-[#050505] md:grid-cols-2">
      <div className="relative hidden overflow-hidden md:block">
        <div className="absolute inset-0">
          <GradientBlinds
            gradientColors={['#7a2f00', '#ff6a00', '#ffb566', '#ff8a3d']}
            angle={15}
            noise={0.25}
            blindCount={14}
            blindMinWidth={50}
            spotlightRadius={0.6}
            spotlightSoftness={1.2}
            spotlightOpacity={0.9}
            mouseDampening={0.18}
            distortAmount={0.4}
            shineDirection="left"
            mixBlendMode="lighten"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />

        <div className="pointer-events-none relative flex h-full flex-col justify-between p-12 lg:p-16">
          <Link to="/" className="pointer-events-auto flex w-fit items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-9 w-9 rounded-xl" />
            <span className="text-lg font-medium tracking-tight text-white">LaranjaPay</span>
          </Link>

          <div>
            <h2 className="max-w-md text-4xl font-medium leading-[1.1] tracking-tight text-white lg:text-5xl">
              Comece a receber hoje.
            </h2>
            <p className="mt-4 max-w-sm text-white/70">
              Conta aprovada em minutos. Sem mensalidade, sem burocracia — taxa só quando você
              vende.
            </p>
            <ul className="mt-8 space-y-3">
              {['PIX instantâneo, saque 24/7', 'Antifraude embutido', 'Taxas até 4x menores que o mercado'].map((t) => (
                <li key={t} className="flex items-center gap-2.5 text-[14.5px] text-white/85">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
            +2.4M processados via PIX
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 md:hidden">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-8 w-8 rounded-lg" />
            <span className="text-lg font-medium tracking-tight text-white">LaranjaPay</span>
          </div>

          <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
            <button
              onClick={() => setTab('entrar')}
              className={`flex-1 rounded-lg py-2.5 font-mono text-[12.5px] uppercase tracking-[0.08em] transition-colors ${
                tab === 'entrar' ? 'bg-white text-black' : 'text-white/50 hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              onClick={() => setTab('cadastrar')}
              className={`flex-1 rounded-lg py-2.5 font-mono text-[12.5px] uppercase tracking-[0.08em] transition-colors ${
                tab === 'cadastrar' ? 'bg-white text-black' : 'text-white/50 hover:text-white'
              }`}
            >
              Criar conta
            </button>
          </div>

          <div className="mt-8">
            <h1 className="text-2xl font-medium tracking-tight text-white">
              {tab === 'entrar' ? 'Bem-vindo de volta' : 'Crie sua conta'}
            </h1>
            <p className="mt-1.5 text-sm text-white/45">
              {tab === 'entrar' ? 'Entre pra ver seu painel.' : 'Leva menos de 2 minutos.'}
            </p>
          </div>

          <div className="mt-6">{tab === 'entrar' ? <LoginForm /> : <SignupForm />}</div>
        </div>
      </div>
    </div>
  )
}
