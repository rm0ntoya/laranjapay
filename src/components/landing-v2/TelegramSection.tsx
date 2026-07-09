"use client";

import { Check, ChevronRight } from "lucide-react";
import { Accent, CtaButton, Eyebrow } from "./primitives";
import { Reveal, RevealGroup, RevealItem } from "./Reveal";

const BULLETS = [
  "Bots de venda com entrega automática",
  "Fluxos e funis prontos no painel",
  "Cobrança direto no chat, PIX na hora",
  "Sem envio de documentos para começar",
];

const MSGS = [
  { from: "bot", text: "Seu plano VIP está pronto. Toque para liberar o acesso:", cta: "Pagar R$ 49,90" },
  { from: "bot", text: "QR Code PIX gerado — válido por 30 min.", qr: true },
  { from: "user", text: "pago!" },
  { from: "bot", text: "Pagamento aprovado — acesso liberado.", ok: true },
] as const;

function ChatMock() {
  return (
    <div className="mx-auto w-full max-w-[320px] rounded-[2.5rem] border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-3 shadow-[var(--lp2-shadow-card)]" aria-hidden="true">
      <div className="mb-3 flex items-center gap-2.5 border-b border-[var(--lp2-border)] px-2 pb-3">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-[11px] font-bold text-white">LP</span>
        <div>
          <p className="text-xs font-semibold text-[var(--lp2-text)]">LaranjaBot</p>
          <p className="text-[10px] text-[var(--lp2-success)]">online</p>
        </div>
      </div>
      <RevealGroup stagger={0.15} className="flex flex-col gap-2.5 px-1 pb-2">
        {MSGS.map((m, i) => (
          <RevealItem key={i} className={m.from === "user" ? "self-end" : "self-start"}>
            <div
              className={`max-w-[230px] px-3.5 py-2.5 text-xs leading-relaxed ${
                m.from === "user"
                  ? "rounded-2xl rounded-tr-md bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] text-white"
                  : "rounded-2xl rounded-tl-md border border-[var(--lp2-border)] bg-[var(--lp2-surface)] text-[var(--lp2-text)]"
              }`}
            >
              {"ok" in m && m.ok && <Check className="mb-1 h-4 w-4 text-[var(--lp2-success)]" strokeWidth={2} />}
              {m.text}
              {"cta" in m && m.cta && (
                <span className="mt-2 block rounded-lg border border-[var(--lp2-orange)]/40 px-3 py-1.5 text-center font-semibold text-[var(--lp2-orange)]">
                  {m.cta}
                </span>
              )}
              {"qr" in m && m.qr && (
                <span className="mt-2 grid grid-cols-5 gap-[3px]" aria-hidden>
                  {[1,0,1,1,0, 0,1,0,1,1, 1,1,0,0,1, 0,1,1,0,1, 1,0,1,1,0].map((on, j) => (
                    <span key={j} className={`h-2 w-2 rounded-[2px] ${on ? "bg-[var(--lp2-orange)]" : "bg-transparent"}`} />
                  ))}
                </span>
              )}
            </div>
          </RevealItem>
        ))}
      </RevealGroup>
    </div>
  );
}

export function TelegramSection() {
  return (
    <section
      id="telegram"
      aria-labelledby="telegram-title"
      className="scroll-mt-24 bg-[linear-gradient(180deg,#FFF4EA_0%,#F7F6F4_100%)] py-24 md:py-32 dark:bg-[radial-gradient(100%_100%_at_50%_0%,#0A1218_0%,#050505_70%)]"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 md:px-8 lg:grid-cols-2">
        <div>
          <Reveal><Eyebrow>Para quem opera de verdade</Eyebrow></Reveal>
          <Reveal delay={0.08}>
            <h2
              id="telegram-title"
              className="font-sora mt-4 flex items-start gap-1 text-3xl font-bold leading-[1.1] tracking-[-0.02em] text-[var(--lp2-text)] md:text-5xl"
              style={{ textWrap: "balance" }}
            >
              <ChevronRight aria-hidden className="mt-1 h-7 w-7 shrink-0 text-[var(--lp2-orange)] md:mt-1.5 md:h-9 md:w-9" strokeWidth={2.5} />
              <span>Escala no <Accent>Telegram</Accent>.</span>
            </h2>
          </Reveal>
          <RevealGroup className="mt-7 flex flex-col gap-3.5">
            {BULLETS.map((b) => (
              <RevealItem key={b}>
                <p className="flex items-center gap-3 text-[1.0625rem] text-[var(--lp2-text-muted)]">
                  <Check className="h-[18px] w-[18px] shrink-0 text-[var(--lp2-orange)]" strokeWidth={2} />
                  {b}
                </p>
              </RevealItem>
            ))}
          </RevealGroup>
          <Reveal delay={0.3}>
            <div className="mt-9">
              <CtaButton to="/auth" size="lg">Quero começar</CtaButton>
            </div>
          </Reveal>
        </div>
        <Reveal delay={0.15}><ChatMock /></Reveal>
      </div>
    </section>
  );
}
