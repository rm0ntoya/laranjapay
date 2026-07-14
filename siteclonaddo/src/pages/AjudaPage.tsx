import { useState } from 'react'
import {
  Search, ChevronDown, MessageSquareText, Send, Clock, CheckCircle2, LifeBuoy,
  Wallet, QrCode, Link2, ShieldCheck, Workflow,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'

type Faq = { id: string; categoria: string; pergunta: string; resposta: string }
type TicketStatus = 'aberto' | 'em_andamento' | 'resolvido'
type Ticket = { id: string; assunto: string; descricao: string; status: TicketStatus; criadoEm: string }

const CATEGORIA_ICON: Record<string, typeof Wallet> = {
  'Recebimentos': Wallet,
  'Pagamentos e QR': QrCode,
  'Links e produtos': Link2,
  'Segurança da conta': ShieldCheck,
  'Automação': Workflow,
}

const FAQS: Faq[] = [
  { id: 'f1', categoria: 'Recebimentos', pergunta: 'Quanto tempo leva pra cair um PIX recebido?', resposta: 'Recebimentos via PIX caem na hora, 24h por dia, todos os dias — inclusive fins de semana e feriados. O saldo já aparece disponível pra saque assim que a cobrança é confirmada.' },
  { id: 'f2', categoria: 'Recebimentos', pergunta: 'Qual a taxa cobrada por recebimento?', resposta: 'A taxa varia por carteira e volume mensal. Você pode ver o detalhamento completo na página de Relatórios, na aba de taxas, ou falando com seu gerente de contas.' },
  { id: 'f3', categoria: 'Recebimentos', pergunta: 'Posso receber em mais de uma carteira?', resposta: 'Sim. Você pode ter carteiras separadas (ex.: Principal e Plus) e escolher em qual delas cada cobrança, link ou venda vai cair, direto na tela de criação.' },
  { id: 'f4', categoria: 'Pagamentos e QR', pergunta: 'O QR code expira?', resposta: 'Sim, por padrão QR codes de cobrança expiram em 30 minutos após a geração. Depois disso, você precisa gerar uma nova cobrança.' },
  { id: 'f5', categoria: 'Pagamentos e QR', pergunta: 'O cliente pagou mas o status ainda mostra pendente. O que fazer?', resposta: 'Aguarde alguns segundos — a confirmação é automática via webhook do banco. Se passar de 5 minutos, veja o comprovante do cliente e abra um chamado com o ID da transação.' },
  { id: 'f6', categoria: 'Pagamentos e QR', pergunta: 'Como envio uma transferência pra outra conta?', resposta: 'Na tela de Enviar, escolha a carteira de origem, o valor e a chave PIX de destino. Você confirma com sua chave de segurança de 6 dígitos antes do envio ser processado.' },
  { id: 'f7', categoria: 'Links e produtos', pergunta: 'Como crio um link de pagamento?', resposta: 'Vá em Link de pagamento → Criar link. Escolha um modelo (simples, formal, completo ou creator), configure preço e entrega, e o link já fica pronto pra compartilhar.' },
  { id: 'f8', categoria: 'Links e produtos', pergunta: 'Dá pra ter mais de um preço no mesmo link?', resposta: 'Sim, usando o modelo "Creator" você configura até 3 pacotes de preço, cada um com sua própria entrega (arquivo, acesso a grupo, ou instrução manual).' },
  { id: 'f9', categoria: 'Links e produtos', pergunta: 'Como excluo um link de pagamento?', resposta: 'Na tela de gerenciamento de links, clique no menu do link desejado e selecione "Excluir". Você vai precisar confirmar — links excluídos não podem ser reativados.' },
  { id: 'f10', categoria: 'Segurança da conta', pergunta: 'Esqueci minha chave de segurança PIX. E agora?', resposta: 'Vá em Segurança → Chave de segurança PIX e defina uma nova, usando sua senha atual pra confirmar a alteração.' },
  { id: 'f11', categoria: 'Segurança da conta', pergunta: 'Como ativo a autenticação de dois fatores?', resposta: 'Em Segurança → Autenticação em duas etapas, escaneie o QR code com um app autenticador (Google Authenticator, Authy) e confirme com o código de 6 dígitos gerado.' },
  { id: 'f12', categoria: 'Automação', pergunta: 'O que é um Fluxo?', resposta: 'Um Fluxo automatiza toda a jornada de venda no seu bot do Telegram: boas-vindas, planos, cobrança PIX e entrega — sem precisar de atendimento manual.' },
  { id: 'f13', categoria: 'Automação', pergunta: 'Posso configurar lembretes automáticos de cobrança?', resposta: 'Sim, em Lembretes você configura até 3 disparos automáticos (por e-mail e WhatsApp) pra clientes que ainda não pagaram, com desconto opcional em cada etapa.' },
]

const TICKETS_INICIAIS: Ticket[] = [
  { id: 't1', assunto: 'Webhook não está disparando', descricao: 'Configurei a URL de webhook no app da API mas não estou recebendo os eventos de pagamento confirmado.', status: 'em_andamento', criadoEm: '10/07 às 14:22' },
  { id: 't2', assunto: 'Dúvida sobre taxa de saque automático', descricao: 'Gostaria de entender melhor como é calculada a taxa do saque automático diário.', status: 'resolvido', criadoEm: '02/07 às 09:15' },
]

const STATUS_MAP: Record<TicketStatus, { label: string; cls: string; icon: typeof Clock }> = {
  aberto: { label: 'Aberto', cls: 'bg-[#ffb566]/15 text-[#ffb566]', icon: Clock },
  em_andamento: { label: 'Em andamento', cls: 'bg-blue-500/15 text-blue-400', icon: Clock },
  resolvido: { label: 'Resolvido', cls: 'bg-emerald-500/15 text-emerald-400', icon: CheckCircle2 },
}

export default function AjudaPage() {
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<string | null>('f1')
  const [formOpen, setFormOpen] = useState(false)
  const [assunto, setAssunto] = useState('')
  const [descricao, setDescricao] = useState('')
  const [sent, setSent] = useState(false)
  const [tickets, setTickets] = useState<Ticket[]>(TICKETS_INICIAIS)

  const termo = busca.trim().toLowerCase()
  const filtradas = termo
    ? FAQS.filter((f) => f.pergunta.toLowerCase().includes(termo) || f.resposta.toLowerCase().includes(termo))
    : FAQS

  const categorias = Array.from(new Set(filtradas.map((f) => f.categoria)))

  function enviarChamado() {
    if (!assunto.trim() || descricao.trim().length < 10) return
    const novo: Ticket = {
      id: `t${Date.now()}`,
      assunto: assunto.trim(),
      descricao: descricao.trim(),
      status: 'aberto',
      criadoEm: 'agora mesmo',
    }
    setTickets((prev) => [novo, ...prev])
    setAssunto('')
    setDescricao('')
    setSent(true)
    setTimeout(() => {
      setSent(false)
      setFormOpen(false)
    }, 1800)
  }

  return (
    <PainelShell title="Ajuda">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Hero de busca sobre banner */}
        <div className="relative isolate overflow-hidden rounded-[32px] border border-white/[0.08]">
          <img
            src="/images/relatorios-banner.png"
            alt="Pintura em tons de laranja"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/40 via-[#050505]/75 to-[#050505]" />
          <div className="relative flex flex-col items-center gap-5 px-6 py-16 text-center sm:py-20">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#ff6a00]/15 text-[#ff8a3d]">
              <LifeBuoy className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-3xl font-medium tracking-tight text-white sm:text-4xl">Como podemos ajudar?</h2>
              <p className="mt-2 text-sm text-white/60">Busque nas perguntas frequentes ou fale com o suporte.</p>
            </div>
            <div className="relative w-full max-w-xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/35" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Ex.: QR code, chave PIX, webhook..."
                className="h-[3.25rem] w-full rounded-2xl border border-white/[0.1] bg-black/50 pl-12 pr-4 text-sm text-white shadow-2xl outline-none backdrop-blur-xl transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
          </div>
        </div>

        {/* FAQ por categoria */}
        <div className="space-y-5">
          {categorias.length === 0 ? (
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-10 text-center backdrop-blur-xl">
              <p className="text-sm text-white/45">Nenhum resultado pra "{busca}". Tenta outro termo ou abre um chamado abaixo.</p>
            </div>
          ) : (
            categorias.map((cat) => {
              const CatIcon = CATEGORIA_ICON[cat] ?? LifeBuoy
              const itens = filtradas.filter((f) => f.categoria === cat)
              return (
                <div key={cat} className="rounded-3xl border border-white/[0.08] bg-black/40 backdrop-blur-xl">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-6 py-4">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#ff6a00]/[0.1] text-[#ff8a3d]">
                      <CatIcon className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-white">{cat}</h3>
                    <span className="ml-auto font-mono text-[11px] text-white/30">{itens.length}</span>
                  </div>
                  <div className="divide-y divide-white/[0.05]">
                    {itens.map((f) => {
                      const open = aberta === f.id
                      return (
                        <div key={f.id}>
                          <button
                            onClick={() => setAberta(open ? null : f.id)}
                            className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                          >
                            <span className={`text-[14px] font-medium ${open ? 'text-white' : 'text-white/75'}`}>{f.pergunta}</span>
                            <ChevronDown className={`h-4 w-4 shrink-0 text-white/35 transition-transform ${open ? 'rotate-180' : ''}`} />
                          </button>
                          {open && (
                            <div className="px-6 pb-5">
                              <p className="text-[13.5px] leading-relaxed text-white/55">{f.resposta}</p>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Seus chamados */}
        {tickets.length > 0 && (
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h3 className="mb-4 text-sm font-semibold text-white">Seus chamados</h3>
            <div className="space-y-2.5">
              {tickets.map((t) => {
                const s = STATUS_MAP[t.status]
                const Icon = s.icon
                return (
                  <div key={t.id} className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/40" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-medium text-white/90">{t.assunto}</p>
                        <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${s.cls}`}>{s.label}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12.5px] text-white/45">{t.descricao}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-white/30">{t.criadoEm}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Ainda precisa de ajuda? */}
        <div className="rounded-[32px] border border-[#ff6a00]/20 bg-gradient-to-b from-[#160c05] to-black p-7 sm:p-9">
          <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-medium text-white">
                <MessageSquareText className="h-5 w-5 text-[#ff8a3d]" /> Ainda precisa de ajuda?
              </h3>
              <p className="mt-1 text-sm text-white/55">Abre um chamado e nosso time responde o mais rápido possível.</p>
            </div>
            {!formOpen && (
              <button
                onClick={() => setFormOpen(true)}
                className="btn-brand mt-3 flex h-11 shrink-0 items-center gap-2 rounded-xl px-6 text-sm font-semibold text-white sm:mt-0"
              >
                Abrir chamado
              </button>
            )}
          </div>

          {formOpen && (
            <div className="mt-6 space-y-4 border-t border-white/[0.08] pt-6">
              {sent ? (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  <p className="text-sm text-white/80">Chamado enviado! Nosso time já foi notificado.</p>
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Assunto</label>
                    <input
                      value={assunto}
                      onChange={(e) => setAssunto(e.target.value.slice(0, 80))}
                      placeholder="Ex.: Webhook não está disparando"
                      className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Descrição</label>
                    <textarea
                      value={descricao}
                      onChange={(e) => setDescricao(e.target.value.slice(0, 600))}
                      rows={4}
                      placeholder="Conta com detalhes o que está acontecendo..."
                      className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setFormOpen(false)}
                      className="h-11 rounded-xl border border-white/[0.1] px-5 text-sm font-medium text-white/70 transition-colors hover:bg-white/[0.04]"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={enviarChamado}
                      disabled={!assunto.trim() || descricao.trim().length < 10}
                      className="btn-brand flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      <Send className="h-4 w-4" /> Enviar chamado
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </PainelShell>
  )
}
