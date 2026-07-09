"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy } from "lucide-react";
import { Accent, GhostButton, SectionHeader } from "./primitives";
import { Reveal, RevealGroup, RevealItem, EASE, SPRING } from "./Reveal";

const S = ({ c }: { c: string }) => <span style={{ color: "#FF8A1F" }}>{c}</span>;
const K = ({ c }: { c: string }) => <span style={{ color: "#F5F5F5" }}>{c}</span>;

const TABS = [
  {
    id: "cashin",
    label: "Criar cobrança",
    plain: `curl -X POST https://api.laranja.site/api/v2/transactions/cashin \\
  -H "Authorization: Bearer sk_live_..." \\
  -d '{ "amount": 250.00, "external_id": "pedido_1042", "description": "Pedido #1042" }'`,
    body: (
      <>
        {`curl -X POST https://api.laranja.site/api/v2/transactions/cashin \\
  -H `}<S c={'"Authorization: Bearer sk_live_•••"'} />{` \\
  -H `}<S c={'"Content-Type: application/json"'} />{` \\
  -d '{
    `}<K c={'"amount"'} />{`: 250.00,
    `}<K c={'"external_id"'} />{`: `}<S c={'"pedido_1042"'} />{`,
    `}<K c={'"description"'} />{`: `}<S c={'"Pedido #1042 — Loja ABC"'} />{`
  }'`}
      </>
    ),
    response: (
      <>
        {`{
  `}<K c={'"transaction_id"'} />{`: `}<S c={'"txn_9Km3xPqR"'} />{`,
  `}<K c={'"status"'} />{`: `}<S c={'"pending_payment"'} />{`,
  `}<K c={'"payment_info"'} />{`: { `}<K c={'"qrcode"'} />{`: `}<S c={'"00020126580014br.gov.bcb.pix..."'} />{` }
}`}
      </>
    ),
  },
  {
    id: "webhook",
    label: "Webhook",
    plain: `POST seu-endpoint
X-Signature: sha256=...

{
  "event": "cashin.confirmed",
  "transaction_id": "txn_9Km3xPqR",
  "external_id": "pedido_1042",
  "amount": 250.00,
  "fee": 2.49,
  "net": 247.51,
  "currency": "BRL",
  "status": "confirmed",
  "confirmed_at": "2026-06-17T14:35:12.000Z"
}`,
    body: (
      <>
        {`# Você recebe no seu endpoint:
POST /webhooks/laranjapay
`}<K c={"X-Signature"} />{`: `}<S c={'"sha256=f3a1b2c4..."'} />{`

{
  `}<K c={'"event"'} />{`: `}<S c={'"cashin.confirmed"'} />{`,
  `}<K c={'"transaction_id"'} />{`: `}<S c={'"txn_9Km3xPqR"'} />{`,
  `}<K c={'"external_id"'} />{`: `}<S c={'"pedido_1042"'} />{`,
  `}<K c={'"amount"'} />{`: 250.00,
  `}<K c={'"fee"'} />{`: 2.49,
  `}<K c={'"net"'} />{`: 247.51,
  `}<K c={'"currency"'} />{`: `}<S c={'"BRL"'} />{`,
  `}<K c={'"status"'} />{`: `}<S c={'"confirmed"'} />{`,
  `}<K c={'"confirmed_at"'} />{`: `}<S c={'"2026-06-17T14:35:12.000Z"'} />{`
}`}
      </>
    ),
    response: (
      <>{`# Valide o HMAC-SHA256 e responda:
200 OK`}</>
    ),
  },
  {
    id: "cashout",
    label: "Enviar PIX",
    plain: `curl -X POST https://api.laranja.site/api/v2/transactions/cashout \\
  -H "Authorization: Bearer sk_live_•••" \\
  -H "Content-Type: application/json" \\
  -H "X-Signature: <HMAC-SHA256>" \\
  -H "X-Timestamp: 1751897400" \\
  -H "X-Nonce: <uuid>" \\
  -d '{ "external_id": "saque_001", "amount": 50.00, "key": "joao@email.com", "key_type": "email", "name": "João Silva", "wallet": "principal" }'`,
    body: (
      <>
        {`curl -X POST https://api.laranja.site/api/v2/transactions/cashout \\
  -H `}<S c={'"Authorization: Bearer sk_live_•••"'} />{` \\
  -H `}<S c={'"Content-Type: application/json"'} />{` \\
  -H `}<S c={'"X-Signature: <HMAC-SHA256>"'} />{` \\
  -H `}<S c={'"X-Timestamp: 1751897400"'} />{` \\
  -H `}<S c={'"X-Nonce: <uuid>"'} />{` \\
  -d '{
    `}<K c={'"external_id"'} />{`: `}<S c={'"saque_001"'} />{`,
    `}<K c={'"amount"'} />{`: 50.00,
    `}<K c={'"key"'} />{`: `}<S c={'"joao@email.com"'} />{`,
    `}<K c={'"key_type"'} />{`: `}<S c={'"email"'} />{`,
    `}<K c={'"name"'} />{`: `}<S c={'"João Silva"'} />{`,
    `}<K c={'"wallet"'} />{`: `}<S c={'"principal"'} />{`
  }'`}
      </>
    ),
    response: (
      <>
        {`{
  `}<K c={'"transaction_id"'} />{`: `}<S c={'"txn_7NpXqRmL"'} />{`,
  `}<K c={'"external_id"'} />{`: `}<S c={'"saque_001"'} />{`,
  `}<K c={'"amount"'} />{`: 50.00,
  `}<K c={'"fee"'} />{`: 1.99,
  `}<K c={'"currency"'} />{`: `}<S c={'"BRL"'} />{`,
  `}<K c={'"status"'} />{`: `}<S c={'"processing"'} />{`,
  `}<K c={'"wallet"'} />{`: `}<S c={'"principal"'} />{`,
  `}<K c={'"created_at"'} />{`: `}<S c={'"2026-06-17T14:30:00.000Z"'} />{`
}`}
      </>
    ),
  },
];

export function ApiSection() {
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(TABS[tab].plain).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section id="api" aria-labelledby="api-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      <div className="grid items-center gap-14 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <SectionHeader
            id="api-title"
            eyebrow="API de revenda"
            title={<>Integre em <Accent>minutos</Accent>, não em semanas.</>}
          />
          <RevealGroup className="-mt-6 mb-8 flex flex-col gap-3">
            {["REST + webhooks assinados com HMAC-SHA256", "Ambiente de testes para validar sem risco", "Documentação completa com exemplos prontos"].map((b) => (
              <RevealItem key={b}>
                <p className="flex items-center gap-3 text-[15px] text-[var(--lp2-text-muted)]">
                  <Check className="h-[18px] w-[18px] shrink-0 text-[var(--lp2-orange)]" strokeWidth={2} />
                  {b}
                </p>
              </RevealItem>
            ))}
          </RevealGroup>
          <Reveal><GhostButton to="/docs">Ler documentação <ArrowRight className="h-4 w-4" strokeWidth={1.5} /></GhostButton></Reveal>
        </div>

        <Reveal delay={0.1}>
          {/* Janela SEMPRE escura — decisão deliberada, ver ideia.md §4.8 */}
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0A0A0C] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex gap-2" aria-hidden>
                {[0, 1, 2].map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full bg-white/15" />)}
              </div>
              <div className="flex gap-1" role="tablist" aria-label="Exemplos de API">
                {TABS.map((t, i) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={i === tab}
                    onClick={() => setTab(i)}
                    className={`lp2-focus relative min-h-[44px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                      i === tab ? "text-white" : "text-white/50 hover:text-white/80"
                    }`}
                  >
                    {i === tab && (
                      <motion.span layoutId="api-tab" className="absolute inset-0 rounded-full bg-white/10" transition={{ duration: 0.25, ease: EASE }} />
                    )}
                    <span className="relative">{t.label}</span>
                  </button>
                ))}
              </div>
              <button
                onClick={copy}
                aria-label="Copiar código"
                className="lp2-focus relative grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-white/60 transition-[color,transform] hover:text-white active:scale-[0.96]"
              >
                <motion.span className="absolute" animate={copied ? { opacity: 0, scale: 0.25, filter: "blur(4px)" } : { opacity: 1, scale: 1, filter: "blur(0px)" }} transition={SPRING}>
                  <Copy className="h-4 w-4" strokeWidth={1.5} />
                </motion.span>
                <motion.span className="absolute text-[#4ade80]" animate={copied ? { opacity: 1, scale: 1, filter: "blur(0px)" } : { opacity: 0, scale: 0.25, filter: "blur(4px)" }} transition={SPRING}>
                  <Check className="h-4 w-4" strokeWidth={2} />
                </motion.span>
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE }}
              >
                <pre className="overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed text-[#B8B6B8]">
                  {TABS[tab].body}
                </pre>
                <div className="border-t border-white/10 px-5 py-3">
                  <span className="mb-2 inline-block rounded-full bg-[#4ade80]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#4ade80]">
                    200 OK
                  </span>
                  <pre className="overflow-x-auto font-mono text-[12.5px] leading-relaxed text-[#B8B6B8]">
                    {TABS[tab].response}
                  </pre>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
