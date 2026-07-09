"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Code2, CreditCard, Link2, MessageCircle, Send, Webhook } from "lucide-react";
import { Accent, SectionHeader } from "./primitives";
import { Reveal, RevealGroup, RevealItem, EASE } from "./Reveal";

const INTEGRATIONS = [
  { icon: Send, label: "Telegram" },
  { icon: MessageCircle, label: "WhatsApp" },
  { icon: Code2, label: "API REST" },
  { icon: Webhook, label: "Webhooks" },
  { icon: CreditCard, label: "Checkout" },
  { icon: Link2, label: "Links" },
];

export const FAQ_ITEMS = [
  { q: "Preciso enviar documentos para começar?", a: "Não para criar a conta e começar a operar. Verificações adicionais podem ser pedidas conforme o volume cresce." },
  { q: "Quanto custa?", a: "Taxa única de R$ 0,50 por transação PIX recebida. Sem mensalidade, sem setup, sem surpresa." },
  { q: "Quando o dinheiro cai?", a: "Na hora. PIX tem liquidação instantânea e o saldo fica disponível assim que o pagamento é confirmado." },
  { q: "Como funciona o saque protegido?", a: "Todo saque exige a sua chave de segurança. Sem ela, ninguém move o dinheiro — nem a gente." },
  { q: "Posso integrar com meu bot do Telegram?", a: "Sim. Bots, fluxos e cobrança no chat são nativos da plataforma, sem gambiarra." },
  { q: "Tem API?", a: "REST completa com webhooks assinados (HMAC-SHA256), sandbox e documentação com exemplos prontos." },
  { q: "Funciona para nicho hot?", a: "Sim. A plataforma foi construída para quem opera em nichos que outros gateways recusam." },
  { q: "Como falo com o suporte?", a: "Pelo painel, na área de ajuda — respondemos rápido de verdade." },
];

export function FaqIntegrations() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      {/* Integrações */}
      <Reveal>
        <p className="mb-5 text-center text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">
          Conecta com o que você já usa
        </p>
      </Reveal>
      <RevealGroup className="-mx-5 mb-24 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
        {INTEGRATIONS.map(({ icon: Icon, label }) => (
          <RevealItem key={label} className="snap-center">
            <div className="lp2-glass group flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 transition-transform duration-200 hover:-translate-y-0.5">
              <Icon className="h-4 w-4 text-[var(--lp2-text-muted)] transition-colors duration-150 group-hover:text-[var(--lp2-orange)]" strokeWidth={1.5} />
              <span className="whitespace-nowrap text-sm font-medium text-[var(--lp2-text)]">{label}</span>
            </div>
          </RevealItem>
        ))}
      </RevealGroup>

      {/* FAQ */}
      <SectionHeader id="faq-title" align="center" eyebrow="Dúvidas" title={<>Perguntas <Accent>frequentes</Accent>.</>} />
      <div className="mx-auto max-w-2xl">
        {FAQ_ITEMS.map((item, i) => (
          <div key={item.q} className="border-b border-[var(--lp2-border)]">
            <button
              onClick={() => setOpen(open === i ? null : i)}
              aria-expanded={open === i}
              aria-controls={`faq-a-${i}`}
              className="lp2-focus flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-4 py-5 text-left"
            >
              <span className="text-base font-medium text-[var(--lp2-text)]">{item.q}</span>
              <motion.span
                animate={{ rotate: open === i ? 180 : 0 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="shrink-0 text-[var(--lp2-text-faint)]"
              >
                <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.div
                  id={`faq-a-${i}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="overflow-hidden"
                >
                  <p className="pb-5 text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
                    {item.a}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </section>
  );
}
