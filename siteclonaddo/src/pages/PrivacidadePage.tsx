import {
  ShieldCheck, Fingerprint, Database, Target, Scale, Share2, Lock,
  UserCheck, Cookie, Headset, History, Check,
} from 'lucide-react'
import PublicPageShell from '../components/public/PublicPageShell'

const SECTIONS = [
  { id: 'section-1', number: 1, title: 'Definições e Abrangência', icon: Fingerprint },
  { id: 'section-2', number: 2, title: 'Dados Pessoais que Coletamos', icon: Database },
  { id: 'section-3', number: 3, title: 'Finalidades do Tratamento', icon: Target },
  { id: 'section-4', number: 4, title: 'Bases Legais do Tratamento', icon: Scale },
  { id: 'section-5', number: 5, title: 'Compartilhamento de Dados com Terceiros', icon: Share2 },
  { id: 'section-6', number: 6, title: 'Segurança, Armazenamento e Retenção', icon: Lock },
  { id: 'section-7', number: 7, title: 'Direitos do Titular', icon: UserCheck },
  { id: 'section-8', number: 8, title: 'Cookies e Tecnologias de Rastreamento', icon: Cookie },
  { id: 'section-9', number: 9, title: 'Encarregado (DPO) e Canais de Contato', icon: Headset },
  { id: 'section-10', number: 10, title: 'Alterações desta Política', icon: History },
]

const DIREITOS = [
  'Confirmar a existência de tratamento e acessar seus dados a qualquer momento',
  'Corrigir dados incompletos, inexatos ou desatualizados',
  'Solicitar a portabilidade dos seus dados para outro fornecedor de serviço',
  'Requerer a eliminação de dados tratados com seu consentimento',
  'Revogar o consentimento dado, a qualquer momento, mediante manifestação expressa',
  'Obter informação sobre entidades públicas e privadas com as quais compartilhamos dados',
]

export default function PrivacidadePage() {
  return (
    <PublicPageShell
      eyebrow="Documento legal"
      eyebrowIcon={<ShieldCheck className="h-3.5 w-3.5" />}
      title="Política de Privacidade"
      subtitle="LaranjaPay — Instituição e Intermediadora de Pagamentos S.A."
      sideBanner={{ src: '/images/saque-banner.png', alt: 'Pintura em tons de laranja' }}
    >
      {/* Índice de tópicos */}
      <nav className="mb-8 rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl sm:p-6">
        <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Índice de tópicos</p>
        <ol className="grid gap-1.5 sm:grid-cols-2">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="group flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white"
              >
                <span className="font-mono font-semibold text-[#ff8a3d]">{s.number}.</span>
                <span>{s.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {/* Artigo */}
      <article className="space-y-8 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-9">
        <section id="section-1" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">01.</span> Definições e Abrangência
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Esta Política de Privacidade descreve como a LaranjaPay Instituição e Intermediadora de Pagamentos S.A.
            ("LaranjaPay", "nós") coleta, utiliza, armazena e compartilha dados pessoais de usuários que acessam ou
            utilizam nossa plataforma de pagamentos, aplicativo, API e canais de atendimento.
          </p>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Para os fins desta Política, "dado pessoal" é toda informação relacionada a pessoa natural identificada
            ou identificável, e "titular" é a pessoa a quem os dados pessoais se referem, conforme definido pela Lei
            Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — "LGPD").
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-2" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">02.</span> Dados Pessoais que Coletamos
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Coletamos dados cadastrais (nome, CPF/CNPJ, e-mail, telefone), dados financeiros e de transação (chaves
            PIX, histórico de recebimentos e saques, saldo em conta), dados de verificação de identidade (documentos
            oficiais, selfie para prova de vida) e dados de uso da plataforma (endereço IP, dispositivo, logs de
            acesso e navegação).
          </p>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Também podemos coletar dados fornecidos voluntariamente em contatos com nosso suporte, pesquisas de
            satisfação e formulários de contestação de KYC.
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-3" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">03.</span> Finalidades do Tratamento
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Utilizamos seus dados para viabilizar a prestação do serviço de pagamentos (processamento de cobranças,
            transferências e saques), cumprir obrigações regulatórias perante o Banco Central e órgãos de prevenção
            à lavagem de dinheiro, prevenir fraudes e acessos não autorizados, e aprimorar nossos produtos a partir
            de métricas de uso agregadas.
          </p>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Dados de contato também podem ser usados para envio de comunicados operacionais e, mediante consentimento
            específico, comunicações de marketing sobre novos recursos da plataforma.
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-4" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">04.</span> Bases Legais do Tratamento
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            O tratamento de dados pessoais pela LaranjaPay se fundamenta, conforme o caso, na execução de contrato
            (prestação do serviço de pagamentos), cumprimento de obrigação legal ou regulatória (KYC, PLD/FT),
            legítimo interesse (prevenção a fraudes e segurança da plataforma) e consentimento do titular (para
            comunicações de marketing e cookies não essenciais).
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-5" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">05.</span> Compartilhamento de Dados com Terceiros
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Podemos compartilhar dados com instituições financeiras parceiras para liquidação de transações PIX,
            provedores de infraestrutura tecnológica sob contrato de confidencialidade, autoridades reguladoras e
            judiciais quando exigido por lei, e prestadores de serviço de antifraude e verificação de identidade.
          </p>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Não vendemos dados pessoais a terceiros para fins de marketing de terceiros.
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-6" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">06.</span> Segurança, Armazenamento e Retenção
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Adotamos medidas técnicas e organizacionais como criptografia em trânsito e em repouso, autenticação em
            dois fatores, controle de acesso por privilégio mínimo e monitoramento contínuo de infraestrutura.
            Dados são retidos pelo período necessário ao cumprimento das finalidades informadas e das obrigações
            legais de guarda aplicáveis a instituições de pagamento (mínimo de 5 anos para dados transacionais).
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-7" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">07.</span> Direitos do Titular
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Nos termos da LGPD, você tem direito a:
          </p>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {DIREITOS.map((d) => (
              <li key={d} className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[13.5px] leading-relaxed text-white/70">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                {d}
              </li>
            ))}
          </ul>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-8" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">08.</span> Cookies e Tecnologias de Rastreamento
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Utilizamos cookies essenciais para autenticação e funcionamento da plataforma, e cookies analíticos
            para entender padrões de uso e melhorar a experiência — estes últimos apenas mediante seu consentimento,
            configurável a qualquer momento no painel de preferências de cookies.
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-9" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">09.</span> Encarregado (DPO) e Canais de Contato
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Nosso Encarregado pelo Tratamento de Dados Pessoais (DPO) pode ser contatado pelo e-mail
            <span className="text-white"> privacidade@laranjapay.com</span> para exercício de direitos, dúvidas
            ou solicitações relacionadas a esta Política.
          </p>
        </section>

        <div className="h-px bg-white/[0.06]" />

        <section id="section-10" className="space-y-3 scroll-mt-24">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-white">
            <span className="font-mono text-[#ff8a3d]">10.</span> Alterações desta Política
          </h2>
          <p className="text-[14.5px] leading-relaxed text-white/70">
            Esta Política pode ser atualizada periodicamente para refletir mudanças em nossas práticas ou na
            legislação aplicável. Alterações relevantes serão comunicadas por e-mail ou aviso na plataforma, com
            indicação da data de vigência.
          </p>
          <p className="font-mono text-[12px] text-white/35">Última atualização: julho de 2026.</p>
        </section>
      </article>
    </PublicPageShell>
  )
}
