# Redesign Visual do Checkout (PIX) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reestruturar visualmente `src/routes/pay.$slug.tsx` (checkout público PIX) em 5 zonas (header de produto, aba de método "Pix", formulário com labels fixas, resumo de valores, CTA+selo de segurança) sem alterar nenhuma lógica de negócio, schema, service ou server function.

**Architecture:** Mudança 100% confinada a um arquivo (`src/routes/pay.$slug.tsx`). Extrai 3 sub-componentes locais não exportados (`ProductHeader`, `PaymentMethodTab`, `SummaryBox`) definidos no mesmo arquivo. Estado (`useState`), mutation (`useMutation`), polling (`pollStatus`), e validação client-side (`canSubmit`/`nameOk`/`emailOk`/`cpfOk`/`amountOk`) permanecem byte-a-byte idênticos ao código atual — só a árvore JSX em volta muda.

**Tech Stack:** React (TanStack Start route), Tailwind CSS (classes utilitárias já em uso no projeto: `rounded-xl`, `border-border`, `bg-background`, `text-muted-foreground`, etc.), lucide-react (ícones), TanStack Query (`useQuery`/`useMutation`), QRCode (geração de imagem do código Pix).

## Global Constraints

- Nenhuma mudança em `src/db/schema/*`, `src/services/*`, `src/domain/*`, ou `src/lib/api/*` — esta spec é puramente visual.
- Nenhum método de pagamento novo (cartão, boleto) — a aba "Pix" é decorativa, sem estado, sem outras abas.
- `CheckoutView` (tipo já existente em `src/services/payment-link.ts:132-148`) não muda — usa apenas os campos já existentes: `title`, `description`, `bannerAssetId`, `primaryColor`, `accentColor`, `priceMode`, `amountCents`, `fields.{name,email,cpf}`, `feeMode`, `paused`, `expired`, `exhausted`.
- Container principal mantém `max-w-md` (mobile-first, sem breakpoint novo).
- Sem suite automatizada nova para esta rota (gap conhecido, documentado na spec) — verificação via dev server + Playwright manual e `npx tsc --noEmit`.
- Cores seguem 100% dirigidas por `view.primaryColor`/`view.accentColor`/`view.bannerAssetId` — nenhuma cor hardcoded nova fora dessas variáveis (exceto tokens Tailwind já em uso no projeto como `border-border`, `bg-muted/40`, `text-foreground`).

---

### Task 1: Redesign de `pay.$slug.tsx` em 5 zonas

**Files:**
- Modify: `src/routes/pay.$slug.tsx` (arquivo inteiro será substituído — conteúdo final completo no Step 3 abaixo)

**Interfaces:**
- Consumes: `CheckoutView` de `src/services/payment-link.ts:132-148` (via `getCheckoutFn`), `isValidCPF` de `src/domain/cpf.ts`, `criarCheckoutCobrancaFn`/`getCheckoutStatusFn` de `src/lib/api/payment-link.functions.ts` — todas as assinaturas já existentes, sem mudança.
- Produces: 3 sub-componentes locais não exportados — `ProductHeader({ banner: string; title: string; description: string | null })`, `PaymentMethodTab({ primary: string })`, `SummaryBox({ title: string; displayValue: string })`. Não são consumidos por nenhum outro arquivo (escopo de uma única task/arquivo).

- [ ] **Step 1: Confirmar baseline antes de editar**

Run: `npx tsc --noEmit 2>&1 | grep -i "pay.\$slug" || echo "sem erros pre-existentes em pay.\$slug.tsx"`
Expected: `sem erros pre-existentes em pay.$slug.tsx` (confirma que qualquer erro novo após o Step 3 é introduzido por esta task, não pré-existente).

- [ ] **Step 2: Ler o arquivo atual para referência de diff**

Run: `git diff --stat src/routes/pay.\$slug.tsx` (deve estar vazio — confirma working tree limpo neste arquivo antes de começar).

- [ ] **Step 3: Substituir o conteúdo completo do arquivo**

Substitua o conteúdo completo de `src/routes/pay.$slug.tsx` por:

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck, QrCode } from "lucide-react";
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
    <div className="min-h-dvh bg-muted/30 py-8">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-elevated">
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

              <SummaryBox title={view.title} displayValue={displayValue} />

              {criar.isError && <p className="text-sm text-destructive">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

              <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white shadow-md disabled:opacity-60" style={{ background: primary }}>
                {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pagar com Pix"}
              </button>
            </div>
          )}

          <p className="flex items-center justify-center gap-1.5 border-t border-border pt-4 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="h-4 w-4" /> Pagamento 100% seguro e criptografado via LaranjaPay
          </p>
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

function SummaryBox({ title, displayValue }: { title: string; displayValue: string }) {
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-muted/40 p-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{title}</span>
        <span>{displayValue}</span>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-bold text-foreground">
        <span>Total</span>
        <span>{displayValue}</span>
      </div>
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

(`displayValue` reproduz exatamente a expressão que já existia no JSX antigo para o preço — nenhum recálculo novo. `nameOk`/`emailOk`/`cpfOk`/`amountOk`/`canSubmit`/mutation/polling continuam idênticos byte-a-byte ao arquivo original.)

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "pay.\$slug" || echo "OK: sem erros novos"`
Expected: `OK: sem erros novos`

- [ ] **Step 5: Rodar a suite completa (garantir zero regressão em outros arquivos)**

Run: `npm test`
Expected: todos os testes passam (este arquivo não tem teste próprio, mas mudanças em `lucide-react`/imports não devem quebrar nada fora dele).

- [ ] **Step 6: Verificação manual no browser**

Run: `npm run dev`

No browser (ou via Playwright MCP), navegue a um link de teste e confirme, para cada combinação relevante:

1. **`priceMode = 'fixed'`, todos os campos `'off'`:** header com banner/título, aba "Pix" visível, sem inputs de nome/email/cpf, `SummaryBox` mostra o valor fixo duas vezes (produto e total), botão "Pagar com Pix" habilitado.
2. **`priceMode = 'open'`:** input "Valor" aparece, `SummaryBox` mostra "Você escolhe" até preencher (mantém comportamento idêntico ao anterior — não recalcula a partir do campo digitado, conforme fora-de-escopo da spec), botão desabilitado até digitar valor.
3. **`name/email/cpf` todos `'required'`:** 3 labels fixas aparecem acima dos respectivos inputs com `*`, botão começa desabilitado, habilita só após nome preenchido + email válido + CPF com checksum válido (ex.: `52998224725`).
4. **Submissão válida:** clique em "Pagar com Pix" gera QR code real (fluxo BSPay sandbox), tela troca para o bloco de QR/copiar código, mantendo a aba "Pix" visível no topo do bloco.
5. **Pagamento confirmado:** simule (ou aguarde) status `paid` e confirme a tela de sucesso renderiza igual a antes (apenas re-estilizada).

Para criar/ajustar um link de teste, use a UI em `/app/links` ou atualize direto no banco:
```sql
UPDATE payment_links SET name_field_mode = 'required', email_field_mode = 'required', cpf_field_mode = 'required' WHERE slug = '<seu-slug-de-teste>';
```

Pare o dev server ao final.

- [ ] **Step 7: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): redesign visual do checkout Pix em 5 zonas (header, aba Pix, form com labels fixas, resumo, CTA)"
```

---

## Self-Review

**Spec coverage:**
- Zona 1 `ProductHeader` ✅ (banner + título + descrição)
- Zona 2 `PaymentMethodTab` ✅ (aba "Pix" decorativa)
- Zona 3 formulário com labels fixas ✅ (substitui placeholder-only; mantém renderização condicional por `view.fields.X !== "off"` e sufixo obrigatório/opcional)
- Zona 4 `SummaryBox` ✅ (linha produto + linha total)
- Zona 5 CTA + selo de segurança reforçado ✅
- Estados QR/pago/erro re-estilizados sem mudança de lógica ✅
- Responsividade (`max-w-md` mantido) ✅
- Fora de escopo (cartão/boleto, schema, recalcular desconto pré-submissão) — nenhum touched ✅
- Testes — sem suite automatizada nova, conforme spec; verificação manual no Step 6 cobre as combinações de `priceMode`/`fields` ✅

**Placeholder scan:** nenhum "TBD"/"implementar depois" — todo código é completo e literal.

**Type consistency:** `CheckoutView.fields: { name: FieldMode; email: FieldMode; cpf: FieldMode }` (de `src/services/payment-link.ts`) usado de forma idêntica ao código atual; `ProductHeader`/`PaymentMethodTab`/`SummaryBox` só recebem props primitivas (`string`/`string | null`), sem depender de tipos externos novos.
