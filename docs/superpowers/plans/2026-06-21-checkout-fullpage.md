# Checkout Full-Page (estilo Mercado Pago) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reestruturar `src/routes/pay.$slug.tsx` de card estreito `max-w-md` para layout full-page de 2 colunas (conteúdo de pagamento à esquerda, painel "Detalhes do pagamento" sticky à direita), estilo Mercado Pago, sem alterar nenhuma lógica de negócio.

**Architecture:** Mudança confinada a um arquivo. Toda a lógica de `CheckoutPage` (hooks de estado, `criar` mutation, `pollStatus`, `canSubmit`/`nameOk`/`emailOk`/`cpfOk`/`amountOk`, `displayValue`, early returns de loading/erro) permanece byte-a-byte idêntica — só a árvore JSX do `return` principal e os sub-componentes mudam. Novo sub-componente `PaymentDetailsPanel` (coluna direita) absorve e substitui o `SummaryBox`. `ProductHeader`, `PaymentMethodTab`, `Centered` mantidos.

**Tech Stack:** React (TanStack Start route), Tailwind CSS (grid `lg:grid-cols-[1fr_360px]`, `lg:sticky`), lucide-react (ícones), TanStack Query, QRCode.

## Global Constraints

- Nenhuma mudança em schema/service/server-function/domínio — puramente visual/layout.
- PIX-only mantido — sem método de pagamento novo; aba "Pix" continua sozinha.
- Lógica de estado/mutation/polling/validação (`canSubmit` e derivados, `displayValue`, `criar`, `pollStatus`) byte-a-byte idêntica ao arquivo atual.
- CTA, aba "Pix" e ícone de sucesso usam a **cor do link** (`view.primaryColor`) via `style` inline — cada link tem sua cor; não trocar por token de marca.
- Estrutura/cards/textos usam tokens (`border-border`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-muted/30`, `bg-muted/40`) — nenhuma cor hardcoded nova.
- Telas de indisponibilidade (`Centered`: não encontrado/pausado/expirado/esgotado) e o early return de loading ficam inalterados.
- Container: `max-w-5xl`, grid `grid-cols-1 lg:grid-cols-[1fr_360px] gap-6`; painel direito `lg:sticky lg:top-8`; no mobile o painel vem primeiro (`order-first lg:order-none`).
- Sem suite automatizada nova (gap conhecido) — verificação `npx tsc --noEmit` + Playwright manual.

---

### Task 1: Layout full-page 2 colunas em `pay.$slug.tsx`

**Files:**
- Modify: `src/routes/pay.$slug.tsx` (arquivo inteiro substituído — conteúdo final completo no Step 3)

**Interfaces:**
- Consumes: `CheckoutView` (via `getCheckoutFn`), `isValidCPF` de `@/domain/cpf`, `criarCheckoutCobrancaFn`/`getCheckoutStatusFn` de `@/lib/api/payment-link.functions` — assinaturas já existentes, sem mudança.
- Produces: sub-componentes locais não exportados — `ProductHeader({ banner, title, description })`, `PaymentMethodTab({ primary })`, `PaymentDetailsPanel({ title, displayValue, feeMode, primary })` (novo, substitui `SummaryBox`), `Centered({ title, subtitle })`. Não consumidos por outros arquivos.

- [ ] **Step 1: Confirmar baseline**

Run: `npx tsc --noEmit 2>&1 | grep -i "pay.\$slug" || echo "OK baseline limpo"`
Expected: `OK baseline limpo`

Run: `git diff --stat src/routes/pay.\$slug.tsx`
Expected: vazio (working tree limpo neste arquivo).

- [ ] **Step 2: (referência) confirmar a lógica que deve ser preservada**

Antes de editar, note que estas partes do arquivo atual devem permanecer **idênticas** no arquivo final (só mudam de lugar dentro do JSX, não de conteúdo): os 9 `useState`, o `useEffect` do QR, a `criar` mutation, `pollStatus`, os 5 early returns (`isLoading`/`!view`/`paused`/`expired`/`exhausted`), o bloco `primary`/`banner`, o bloco `EMAIL_RE`/`nameOk`/`emailOk`/`cpfOk`/`amountOk`/`canSubmit`, e o `displayValue`. O Step 3 já os reproduz exatamente — não os reescreva de memória.

- [ ] **Step 3: Substituir o conteúdo completo do arquivo**

Substitua o conteúdo completo de `src/routes/pay.$slug.tsx` por:

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck, QrCode, Store } from "lucide-react";
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn } from "@/lib/api/payment-link.functions";
import { isValidCPF } from "@/domain/cpf";

export const Route = createFileRoute("/pay/$slug")({
  head: () => ({ meta: [{ title: "Pagamento — LaranjaPay" }] }),
  component: CheckoutPage,
});

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { data: view, isLoading } = useQuery({ queryKey: ["checkout", slug], queryFn: () => getCheckoutFn({ data: { slug } }) });

  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [amount, setAmount] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    QRCode.toDataURL(result.qrCode, { margin: 1, width: 220 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => { setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  if (isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!view) return <Centered title="Link não encontrado" subtitle="Verifique o endereço e tente novamente." />;
  if (view.paused) return <Centered title="Pagamento indisponível" subtitle="Este link está pausado no momento." />;
  if (view.expired) return <Centered title="Link expirado" subtitle="Este link de pagamento não está mais ativo." />;
  if (view.exhausted) return <Centered title="Limite atingido" subtitle="Este link já atingiu o número máximo de pagamentos." />;

  const primary = view.primaryColor;
  const banner = view.bannerAssetId
    ? `center/cover url(/api/link-asset/${view.bannerAssetId})`
    : `linear-gradient(135deg, ${view.primaryColor}, ${view.accentColor})`;

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const nameOk = view.fields.name !== "required" || !!payerName.trim();
  const emailOk = view.fields.email !== "required" ? (!payerEmail || EMAIL_RE.test(payerEmail)) : (!!payerEmail && EMAIL_RE.test(payerEmail));
  const cpfOk = view.fields.cpf !== "required" ? (!payerCpf || isValidCPF(payerCpf)) : (!!payerCpf && isValidCPF(payerCpf));
  const amountOk = view.priceMode !== "open" || !!amount;
  const canSubmit = nameOk && emailOk && cpfOk && amountOk;

  const displayValue = view.priceMode === "fixed" && view.amountCents
    ? brl(view.amountCents / 100)
    : view.priceMode === "open"
      ? "Você escolhe"
      : view.amountCents
        ? brl(view.amountCents / 100)
        : "";

  return (
    <div className="min-h-dvh bg-muted/30 px-4 py-8">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Coluna esquerda: conteúdo de pagamento */}
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-elevated">
          <ProductHeader banner={banner} title={view.title} description={view.description} />

          <div className="space-y-5 p-6">
            {paid ? (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <CheckCircle2 className="h-14 w-14" style={{ color: primary }} />
                <p className="text-lg font-bold text-foreground">Pagamento confirmado!</p>
                <p className="text-sm text-muted-foreground">Obrigado. Você já pode fechar esta página.</p>
              </div>
            ) : result ? (
              <div className="space-y-4">
                <PaymentMethodTab primary={primary} />
                <p className="text-center text-sm text-muted-foreground">Escaneie o QR ou copie o código PIX</p>
                {qrImage && (
                  <div className="grid place-items-center">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-2xl border border-border bg-white p-2" />
                  </div>
                )}
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="break-all font-mono text-xs text-foreground">{result.qrCode}</p>
                </div>
                <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primary }}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
                </button>
                <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})</p>
              </div>
            ) : (
              <div className="space-y-4">
                <PaymentMethodTab primary={primary} />

                <div className="space-y-3">
                  {view.priceMode === "open" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-amount">
                      Valor
                      <input id="checkout-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.name !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-name">
                      Nome {view.fields.name === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome completo" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.email !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-email">
                      Email {view.fields.email === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.cpf !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-cpf">
                      CPF {view.fields.cpf === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  <label className="block text-sm font-medium text-foreground" htmlFor="checkout-coupon">
                    Cupom de desconto <span className="font-normal text-muted-foreground">(opcional)</span>
                    <input id="checkout-coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="CUPOM10" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                  </label>
                  {view.feeMode === "pass" && <p className="text-xs text-muted-foreground">A taxa de processamento será somada ao valor.</p>}
                </div>

                {criar.isError && <p className="text-sm text-destructive">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

                <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white shadow-md disabled:opacity-60" style={{ background: primary }}>
                  {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pagar com Pix"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Coluna direita: detalhes do pagamento (sticky; topo no mobile) */}
        <div className="order-first lg:order-none">
          <PaymentDetailsPanel title={view.title} displayValue={displayValue} feeMode={view.feeMode} primary={primary} />
        </div>
      </div>
    </div>
  );
}

function ProductHeader({ banner, title, description }: { banner: string; title: string; description: string | null }) {
  return (
    <div>
      <div className="h-32" style={{ background: banner }} />
      <div className="px-6 pt-5">
        <h1 className="text-xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

function PaymentMethodTab({ primary }: { primary: string }) {
  return (
    <div className="flex gap-2">
      <div className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold" style={{ borderColor: primary, color: primary, background: `${primary}14` }}>
        <QrCode className="h-4 w-4" /> Pix
      </div>
    </div>
  );
}

function PaymentDetailsPanel({ title, displayValue, feeMode, primary }: { title: string; displayValue: string; feeMode: "absorb" | "pass"; primary: string }) {
  return (
    <div className="lg:sticky lg:top-8 h-fit space-y-5 rounded-3xl border border-border bg-card p-6 shadow-elevated">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: `${primary}14`, color: primary }}>
          <Store className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Você está pagando</p>
          <p className="truncate font-semibold text-foreground">{title}</p>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4">
        <p className="text-sm font-semibold text-foreground">Detalhes do pagamento</p>
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Link de pagamento</span>
          <span className="tabular-nums">{displayValue}</span>
        </div>
        {feeMode === "pass" && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Taxa de processamento</span>
            <span>somada no Pix</span>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-border pt-3 text-base font-bold text-foreground">
          <span>Total</span>
          <span className="tabular-nums">{displayValue}</span>
        </div>
      </div>

      <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
        <ShieldCheck className="h-4 w-4" /> Pagamento 100% seguro e criptografado via LaranjaPay
      </p>
    </div>
  );
}

function Centered({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 px-4">
      <div className="max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-elevated">
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}
```

(Diferenças vs. arquivo atual: container vira `grid max-w-5xl lg:grid-cols-[1fr_360px]`; o conteúdo (header+estados) fica na coluna esquerda; `SummaryBox` removido e substituído por `PaymentDetailsPanel` na coluna direita (`lg:sticky`, `order-first` no mobile), com selo de vendedor, linha do item, linha de taxa condicional, Total, e selo de segurança movido para dentro do painel; novo import `Store` do lucide-react. Toda a lógica — hooks, mutation, polling, `canSubmit` e derivados, `displayValue` — é idêntica.)

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "pay.\$slug" || echo "OK: sem erros novos"`
Expected: `OK: sem erros novos`

- [ ] **Step 5: Rodar a suite completa (zero regressão fora do arquivo)**

Run: `npm test`
Expected: PASS (rota sem teste próprio; confirma que o import novo/mudança não quebra nada).

- [ ] **Step 6: Verificação manual no browser**

Run: `npm run dev`

No browser (ou Playwright MCP), navegue a um link de teste e confirme:
1. **Desktop (≥1024px):** 2 colunas — conteúdo à esquerda, painel "Detalhes do pagamento" à direita; rolando a página, o painel direito gruda (`sticky top-8`). Total bate com o valor do link.
2. **Mobile (<1024px, redimensione a janela):** colunas empilham; o painel "Detalhes do pagamento" aparece **acima** do formulário (`order-first`).
3. **`priceMode fixed`:** painel mostra valor fixo em "Link de pagamento" e "Total".
4. **`priceMode open`:** painel mostra "Você escolhe"; campo "Valor" no formulário; botão desabilitado até digitar.
5. **`feeMode pass`:** linha "Taxa de processamento — somada no Pix" aparece no painel.
6. **Fluxo:** preencher campos obrigatórios → "Pagar com Pix" → bloco QR aparece na coluna esquerda (aba Pix + QR + copiar código), painel direito permanece; simular/aguardar `paid` → tela de sucesso na esquerda.
7. **Erro de submissão:** mensagem de erro aparece acima do botão.

Para um link de teste, use a UI em `/app/links` ou ajuste um row existente. Pare o dev server ao final.

- [ ] **Step 7: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): layout full-page 2 colunas com painel Detalhes do pagamento sticky (estilo Mercado Pago)"
```

---

## Self-Review

**Spec coverage:**
- Container full-page `max-w-5xl` grid 2 colunas ✅
- Coluna esquerda = conteúdo (header, aba Pix, formulário/QR/pago, CTA) ✅
- Coluna direita = `PaymentDetailsPanel` sticky (selo vendedor, item, taxa condicional, Total, segurança) ✅
- `SummaryBox` absorvido/removido ✅
- Mobile empilha com painel no topo (`order-first lg:order-none`) ✅
- Cores do link via `style` inline (CTA/aba/sucesso/selo vendedor) ✅
- Lógica preservada byte-a-byte (hooks/mutation/polling/`canSubmit`/`displayValue`) ✅
- Estados QR/pago/erro/indisponibilidade mantidos ✅
- Fora de escopo respeitado: sem método novo, sem mudança de backend ✅
- Testes: sem suite nova, verificação manual no Step 6 cobre desktop/mobile/priceMode/feeMode/fluxo ✅

**Placeholder scan:** nenhum — código completo e literal.

**Type consistency:** `PaymentDetailsPanel` recebe `{ title: string; displayValue: string; feeMode: "absorb" | "pass"; primary: string }` — `feeMode` casa com o tipo de `CheckoutView.feeMode`; chamado com `view.feeMode`/`view.title`/`displayValue`/`primary` exatamente. `ProductHeader`/`PaymentMethodTab`/`Centered` inalterados, mesmas assinaturas do arquivo atual.
