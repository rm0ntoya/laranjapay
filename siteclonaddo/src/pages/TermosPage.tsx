import { FileText } from 'lucide-react'
import PublicPageShell from '../components/public/PublicPageShell'

const SECTIONS = [
  {
    id: 'secao-1',
    number: 1,
    title: 'Natureza da Prestação dos Serviços e Funcionamento Técnico',
    body: [
      'A LaranjaPay atua como instituição de pagamento, oferecendo infraestrutura técnica para recebimento, envio e transferência de valores via PIX, bem como ferramentas de cobrança, links de pagamento e automações associadas.',
      'Os serviços são prestados por meio de contas de pagamento individuais, vinculadas ao CPF ou CNPJ do usuário cadastrado, observadas as regras do Banco Central do Brasil aplicáveis a instituições de pagamento.',
      'A disponibilidade da plataforma pode ser afetada por manutenções programadas, instabilidades de terceiros (câmaras de compensação, provedores de mensageria) ou eventos de força maior, sem que isso configure inadimplemento contratual.',
    ],
  },
  {
    id: 'secao-2',
    number: 2,
    title: 'Isenção Total de Responsabilidade Sobre o Negócio Subjacente (Aviso Legal Crítico)',
    body: [
      'A LaranjaPay não participa, não intermedeia e não possui qualquer ingerência sobre a relação comercial entre o usuário e seus próprios clientes finais. A plataforma processa exclusivamente o fluxo financeiro.',
      'Disputas relativas a produtos, serviços, prazos de entrega, qualidade ou quaisquer obrigações do negócio do usuário são de responsabilidade exclusiva deste, isentando a LaranjaPay de qualquer reclamação de terceiros.',
      'O uso da plataforma para fins ilícitos, fraudulentos ou em desacordo com a legislação vigente resulta em rescisão imediata da conta, sem prejuízo das medidas legais cabíveis.',
    ],
  },
  {
    id: 'secao-3',
    number: 3,
    title: 'Cadastro, Política de "Know Your Customer" (KYC) e Elegibilidade',
    body: [
      'O cadastro exige o fornecimento de dados pessoais verdadeiros e documentação válida, incluindo comprovação de identidade e, quando aplicável, comprovação de atividade econômica.',
      'A LaranjaPay reserva-se o direito de solicitar documentos adicionais a qualquer momento e de suspender contas até a conclusão satisfatória do processo de verificação (KYC).',
      'Menores de idade, pessoas sem capacidade civil plena ou entidades sediadas em jurisdições sancionadas não são elegíveis para utilização dos serviços.',
    ],
  },
  {
    id: 'secao-4',
    number: 4,
    title: 'Política de Prevenção à Lavagem de Dinheiro e Financiamento ao Terrorismo (PLD/FT)',
    body: [
      'Em conformidade com a regulamentação aplicável, a LaranjaPay monitora transações de forma automatizada, podendo reportar operações atípicas aos órgãos competentes, independentemente de notificação prévia ao usuário.',
      'Transações que apresentem indícios de fracionamento, simulação ou origem duvidosa dos recursos poderão ser bloqueadas cautelarmente para análise, conforme detalhado na Seção 5.',
      'O usuário declara, sob as penas da lei, que os recursos movimentados possuem origem lícita e compatível com sua atividade declarada.',
    ],
  },
  {
    id: 'secao-5',
    number: 5,
    title: 'Política Antifraude Severa: Bloqueio Cautelar, Retenção e Confisco Definitivo de Valores',
    body: [
      'Identificado padrão suspeito de fraude, chargeback abusivo ou uso indevido da plataforma, a LaranjaPay poderá reter cautelarmente os saldos disponíveis pelo prazo necessário à investigação interna.',
      'Confirmada a prática fraudulenta mediante análise documentada, os valores retidos poderão ser definitivamente confiscados e destinados à cobertura de prejuízos causados a terceiros ou à própria plataforma, sem direito a reembolso.',
      'Recursos de contestação devem ser formalizados através dos canais oficiais de suporte, acompanhados de documentação comprobatória, no prazo de até 30 dias corridos da notificação de bloqueio.',
    ],
  },
  {
    id: 'secao-6',
    number: 6,
    title: 'Segurança Cibernética, Credenciais e Proteção de Dados (LGPD)',
    body: [
      'O usuário é integralmente responsável pela guarda de suas credenciais de acesso, chave de segurança PIX e dispositivos de autenticação em duas etapas, isentando a LaranjaPay de acessos não autorizados decorrentes de negligência.',
      'O tratamento de dados pessoais observa os princípios da Lei Geral de Proteção de Dados (LGPD), conforme detalhado em nossa Política de Privacidade, incluindo finalidade, necessidade e transparência.',
      'Em caso de incidente de segurança que exponha dados pessoais, a LaranjaPay notificará os usuários afetados e a Autoridade Nacional de Proteção de Dados nos prazos legalmente exigidos.',
    ],
  },
  {
    id: 'secao-7',
    number: 7,
    title: 'Tarifas Transparentes, Remuneração e Operação',
    body: [
      'As tarifas aplicáveis a cada modalidade de serviço (recebimento, saque, cobrança recorrente) estão disponíveis de forma transparente no painel do usuário e podem ser revisadas mediante aviso prévio de 30 dias.',
      'Não há cobrança de tarifas ocultas: qualquer taxa promocional ("taxa zero") está sujeita às condições de elegibilidade divulgadas no momento da oferta.',
      'A LaranjaPay poderá reter valores referentes a tarifas em aberto diretamente do saldo disponível do usuário.',
    ],
  },
  {
    id: 'secao-8',
    number: 8,
    title: 'Disposições Finais, Jurisdição e Foro Aplicável',
    body: [
      'Estes Termos poderão ser atualizados periodicamente, sendo a versão vigente sempre a publicada nesta página, com data de última revisão indicada no rodapé.',
      'O uso continuado da plataforma após alterações constitui aceite tácito das novas condições.',
      'Fica eleito o foro da comarca da sede da LaranjaPay para dirimir quaisquer controvérsias oriundas destes Termos, com renúncia expressa a qualquer outro, por mais privilegiado que seja.',
    ],
  },
]

export default function TermosPage() {
  return (
    <PublicPageShell
      eyebrow="Documento legal"
      eyebrowIcon={<FileText className="h-3.5 w-3.5" />}
      title="Termos e Condições Gerais de Uso"
      subtitle="LaranjaPay — Instituição e Intermediadora de Pagamentos S.A."
      sideBanner={{ src: '/images/fluxos-banner.png', alt: 'Pintura de dois homens cochichando, em tons de laranja' }}
    >
      <nav className="mb-8 rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl sm:p-6">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Índice de tópicos</p>
        <ol className="grid gap-2 sm:grid-cols-2">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="group flex items-start gap-2 rounded-lg px-2 py-1.5 text-[13.5px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white"
              >
                <span className="font-mono font-semibold text-[#ff8a3d]">{section.number}.</span>
                <span>{section.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <article className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl sm:p-8">
        <div className="space-y-10">
          {SECTIONS.map((section, i) => (
            <section key={section.id} id={section.id} className={i > 0 ? 'border-t border-white/[0.06] pt-10' : ''}>
              <h2 className="text-lg font-semibold text-white sm:text-xl">
                <span className="mr-2 font-mono text-[#ff8a3d]">{section.number}.</span>
                {section.title}
              </h2>
              <div className="mt-3 space-y-3">
                {section.body.map((p, pi) => (
                  <p key={pi} className="text-[14.5px] leading-relaxed text-white/70">
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>

      <p className="mt-6 text-center font-mono text-[11.5px] text-white/30">Última revisão: julho de 2026</p>
    </PublicPageShell>
  )
}
