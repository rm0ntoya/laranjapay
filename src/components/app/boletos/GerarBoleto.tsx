import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Copy, Download, FileText, Loader2, CheckCircle2 } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarBoletoFn, getBoletoFn } from "@/lib/api/boleto.functions";

function inputCls() {
  return "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";
}

function textareaCls() {
  return "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";
}

function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Formata uma data-only ISO (YYYY-MM-DD) direto pelas partes da string — evita o
 *  bug clássico de `new Date('YYYY-MM-DD')` virar o dia anterior em fusos negativos. */
function formatDateBR(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** Máscara leve de CPF/CNPJ só pra exibição — o estado guarda sempre dígitos puros
 *  (não há lib de máscara no projeto, então isso é só formatação local). */
function formatCpfCnpj(digits: string) {
  const d = digits.slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return d
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function toNumber(s: string): number {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

type DiscountFineType = "FIXED" | "PERCENTAGE";
interface DiscountState { on: boolean; value: string; type: DiscountFineType; days: string }
interface InterestState { on: boolean; percent: string }
interface FineState { on: boolean; value: string; type: DiscountFineType }

const TODAY_ISO = toISODate(new Date());
const DEFAULT_DUE_DATE = toISODate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

export function GerarBoleto({ onCreated }: { onCreated: () => void }) {
  const qc = useQueryClient();

  const [payerName, setPayerName] = useState("");
  const [payerCpfCnpj, setPayerCpfCnpj] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [dueDate, setDueDate] = useState(DEFAULT_DUE_DATE);

  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [discount, setDiscount] = useState<DiscountState>({ on: false, value: "", type: "FIXED", days: "0" });
  const [interest, setInterest] = useState<InterestState>({ on: false, percent: "" });
  const [fine, setFine] = useState<FineState>({ on: false, value: "", type: "FIXED" });

  const [hasDelivery, setHasDelivery] = useState(false);
  const [deliveryContent, setDeliveryContent] = useState("");
  const [deliverySubject, setDeliverySubject] = useState("");
  const [deliveryBody, setDeliveryBody] = useState("");
  const [sendEmail, setSendEmail] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successData, setSuccessData] = useState<{ id: string; bankSlipUrl: string | null; invoiceUrl: string | null } | null>(null);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  // Validade leve pro disabled do botão (as mesmas 6 regras de validate(), sem setar estado).
  const docDigits = payerCpfCnpj.replace(/\D/g, "");
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail.trim());
  const formValid =
    payerName.trim().length >= 3 &&
    (docDigits.length === 11 || docDigits.length === 14) &&
    numericValor >= 5 &&
    !!dueDate && dueDate >= TODAY_ISO &&
    (!(sendEmail || hasDelivery) || emailOk) &&
    (!hasDelivery || deliveryContent.trim().length > 0);

  // Busca a linha digitável (não vem no retorno da criação) só depois de gerar o
  // boleto, pra permitir "Copiar linha digitável" no card de sucesso.
  const { data: successBoleto } = useQuery({
    queryKey: ["boleto-linha-digitavel", successData?.id],
    queryFn: () => getBoletoFn({ data: { id: successData!.id } }),
    enabled: !!successData,
  });

  const mutation = useMutation({
    mutationFn: () =>
      criarBoletoFn({
        data: {
          payerName: payerName.trim(),
          payerCpfCnpj,
          payerEmail: payerEmail.trim() || undefined,
          payerPhone: payerPhone.trim() || undefined,
          valorReais: numericValor,
          descricao: descricao.trim() || undefined,
          dueDate,
          discount: discount.on
            ? { valueReais: toNumber(discount.value), type: discount.type, dueDateLimitDays: parseInt(discount.days || "0", 10) }
            : undefined,
          interestPercent: interest.on ? toNumber(interest.percent) : undefined,
          fine: fine.on ? { valueReais: toNumber(fine.value), type: fine.type } : undefined,
          hasDelivery,
          deliveryContent: hasDelivery ? deliveryContent.trim() : undefined,
          deliveryEmailSubject: hasDelivery && deliverySubject.trim() ? deliverySubject.trim() : undefined,
          deliveryEmailBody: hasDelivery && deliveryBody.trim() ? deliveryBody.trim() : undefined,
          sendEmailOnCreate: sendEmail,
        },
      }),
    onSuccess: (r) => {
      toast.success("Boleto gerado");
      qc.invalidateQueries({ queryKey: ["boletos"] });
      setSuccessData(r);
    },
    onError: (err: unknown) => {
      toast.error((err as { message?: string })?.message ?? "Não foi possível gerar o boleto.");
    },
  });

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (payerName.trim().length < 3) e.payerName = "Informe o nome completo do pagador.";
    if (payerCpfCnpj.length !== 11 && payerCpfCnpj.length !== 14) e.payerCpfCnpj = "CPF ou CNPJ inválido.";
    if (!(numericValor >= 5)) e.valor = "Valor mínimo de R$ 5,00.";
    if (!dueDate || dueDate < TODAY_ISO) e.dueDate = "Vencimento não pode ser no passado.";
    if ((sendEmail || hasDelivery) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail.trim())) {
      e.payerEmail = "Email é obrigatório pra enviar ou entregar automaticamente.";
    }
    if (hasDelivery && !deliveryContent.trim()) e.deliveryContent = "Descreva o que será entregue.";
    if (discount.on && !(toNumber(discount.value) > 0)) e.discountValue = "Informe o valor do desconto.";
    if (interest.on && !(toNumber(interest.percent) > 0 && toNumber(interest.percent) <= 100)) {
      e.interestPercent = "Informe um percentual entre 0 e 100.";
    }
    if (fine.on && !(toNumber(fine.value) > 0)) e.fineValue = "Informe o valor da multa.";
    return e;
  }

  const handleSubmit = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    mutation.mutate();
  };

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };

  if (successData) {
    return (
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
          <h2 className="mt-3 text-xl font-bold text-foreground">Boleto gerado!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(numericValor)} · vencimento {formatDateBR(dueDate)}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {successData.bankSlipUrl ? (
              <a
                href={successData.bankSlipUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
              >
                <Download className="h-4 w-4" /> Baixar PDF
              </a>
            ) : (
              <span className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground opacity-60">
                <Loader2 className="h-4 w-4 animate-spin" /> Gerando PDF…
              </span>
            )}
            <button
              onClick={() => {
                if (!successBoleto?.identificationField) return;
                navigator.clipboard.writeText(successBoleto.identificationField);
                toast.success("Linha digitável copiada");
              }}
              disabled={!successBoleto?.identificationField}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
            >
              <Copy className="h-4 w-4" />
              {successBoleto?.identificationField ? "Copiar linha digitável" : "Obtendo linha digitável…"}
            </button>
            <button
              onClick={onCreated}
              className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
            >
              Ver em Boletos
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="space-y-6">
        {/* Dados do pagador */}
        <div className="rounded-3xl border border-border bg-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Gerar boleto</h2>
              <p className="text-xs text-muted-foreground">Dados do pagador</p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Nome completo</label>
              <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Ex.: João Silva" className={inputCls()} />
              {errors.payerName && <p role="alert" className="mt-1 text-xs text-destructive">{errors.payerName}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">CPF/CNPJ</label>
                <input
                  inputMode="numeric"
                  value={formatCpfCnpj(payerCpfCnpj)}
                  onChange={(e) => setPayerCpfCnpj(e.target.value.replace(/\D/g, "").slice(0, 14))}
                  placeholder="000.000.000-00"
                  className={inputCls()}
                />
                {errors.payerCpfCnpj && <p role="alert" className="mt-1 text-xs text-destructive">{errors.payerCpfCnpj}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Telefone (opcional)</label>
                <input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} placeholder="(11) 99999-9999" className={inputCls()} />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
              <input
                type="email"
                value={payerEmail}
                onChange={(e) => setPayerEmail(e.target.value)}
                placeholder="pagador@email.com"
                className={inputCls()}
              />
              <p className="mt-1 text-xs text-muted-foreground">Necessário para envio e lembretes.</p>
              {errors.payerEmail && <p role="alert" className="mt-1 text-xs text-destructive">{errors.payerEmail}</p>}
            </div>
          </div>
        </div>

        {/* Cobrança */}
        <div className="rounded-3xl border border-border bg-card p-6">
          <p className="mb-5 text-sm font-semibold text-foreground">Cobrança</p>
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
              <div className="flex min-w-0 items-baseline gap-2 rounded-2xl border border-border bg-muted/20 p-4 focus-within:border-lp-orange-light focus-within:ring-2 focus-within:ring-lp-orange-light/40">
                <span className="shrink-0 text-2xl font-bold text-muted-foreground">R$</span>
                <input
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => handleValor(e.target.value)}
                  placeholder="0,00"
                  className="min-w-0 flex-1 bg-transparent text-3xl font-black tabular-nums text-foreground outline-none placeholder:text-muted-foreground/30"
                />
              </div>
              {errors.valor && <p role="alert" className="mt-1 text-xs text-destructive">{errors.valor}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Descrição (opcional)</label>
                <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Mensalidade julho" className={inputCls()} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Vencimento</label>
                <input type="date" min={TODAY_ISO} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls()} />
                {errors.dueDate && <p role="alert" className="mt-1 text-xs text-destructive">{errors.dueDate}</p>}
              </div>
            </div>
          </div>
        </div>

        {/* Desconto e encargos — colapsável, fechado por padrão */}
        <div className="overflow-hidden rounded-3xl border border-border bg-card">
          <button type="button" onClick={() => setAdvancedOpen((v) => !v)} className="flex w-full items-center justify-between p-6 text-left">
            <div>
              <p className="text-sm font-semibold text-foreground">Desconto e encargos</p>
              <p className="text-xs text-muted-foreground">Opcional — desconto por antecipação, juros e multa por atraso</p>
            </div>
            <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", advancedOpen && "rotate-180")} />
          </button>

          {advancedOpen && (
            <div className="space-y-5 border-t border-border p-6">
              <div className="space-y-3">
                <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
                  <input type="checkbox" checked={discount.on} onChange={(e) => setDiscount((s) => ({ ...s, on: e.target.checked }))} />
                  <span className="font-medium text-foreground">Oferecer desconto por antecipação</span>
                </label>
                {discount.on && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Valor</label>
                      <input inputMode="decimal" value={discount.value} onChange={(e) => setDiscount((s) => ({ ...s, value: e.target.value }))} placeholder="0,00" className={inputCls()} />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Tipo</label>
                      <select value={discount.type} onChange={(e) => setDiscount((s) => ({ ...s, type: e.target.value as DiscountFineType }))} className={inputCls()}>
                        <option value="FIXED">R$ fixo</option>
                        <option value="PERCENTAGE">% percentual</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Até X dias antes do vencimento</label>
                      <input
                        inputMode="numeric"
                        value={discount.days}
                        onChange={(e) => setDiscount((s) => ({ ...s, days: e.target.value.replace(/\D/g, "") }))}
                        placeholder="0"
                        className={inputCls()}
                      />
                    </div>
                    {errors.discountValue && <p role="alert" className="text-xs text-destructive sm:col-span-3">{errors.discountValue}</p>}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
                  <input type="checkbox" checked={interest.on} onChange={(e) => setInterest((s) => ({ ...s, on: e.target.checked }))} />
                  <span className="font-medium text-foreground">Cobrar juros ao mês por atraso</span>
                </label>
                {interest.on && (
                  <div className="max-w-[240px]">
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Juros ao mês (%)</label>
                    <input inputMode="decimal" value={interest.percent} onChange={(e) => setInterest((s) => ({ ...s, percent: e.target.value }))} placeholder="1,00" className={inputCls()} />
                    {errors.interestPercent && <p role="alert" className="mt-1 text-xs text-destructive">{errors.interestPercent}</p>}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
                  <input type="checkbox" checked={fine.on} onChange={(e) => setFine((s) => ({ ...s, on: e.target.checked }))} />
                  <span className="font-medium text-foreground">Cobrar multa por atraso</span>
                </label>
                {fine.on && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Valor</label>
                      <input inputMode="decimal" value={fine.value} onChange={(e) => setFine((s) => ({ ...s, value: e.target.value }))} placeholder="0,00" className={inputCls()} />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Tipo</label>
                      <select value={fine.type} onChange={(e) => setFine((s) => ({ ...s, type: e.target.value as DiscountFineType }))} className={inputCls()}>
                        <option value="FIXED">R$ fixo</option>
                        <option value="PERCENTAGE">% percentual</option>
                      </select>
                    </div>
                    {errors.fineValue && <p role="alert" className="text-xs text-destructive sm:col-span-2">{errors.fineValue}</p>}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Entrega e notificações */}
        <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
          <p className="text-sm font-semibold text-foreground">Entrega e notificações</p>

          <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <input type="checkbox" checked={hasDelivery} onChange={(e) => setHasDelivery(e.target.checked)} />
            <span>
              <b className="text-foreground">Entregar conteúdo após pagamento.</b>{" "}
              <span className="text-muted-foreground">
                Ao confirmar o pagamento, enviamos automaticamente um email com o conteúdo definido abaixo.
              </span>
            </span>
          </label>

          {hasDelivery && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Conteúdo <span className="text-destructive">*</span>
                </label>
                <textarea
                  value={deliveryContent}
                  onChange={(e) => setDeliveryContent(e.target.value)}
                  rows={4}
                  placeholder="Ex.: Acesse seu curso em https://... com login: {{email}}"
                  className={textareaCls()}
                />
                {errors.deliveryContent && <p role="alert" className="mt-1 text-xs text-destructive">{errors.deliveryContent}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Assunto do email (opcional)</label>
                <input
                  value={deliverySubject}
                  onChange={(e) => setDeliverySubject(e.target.value)}
                  placeholder="Seu boleto e acesso chegaram!"
                  className={inputCls()}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Corpo do email (opcional)</label>
                <textarea
                  value={deliveryBody}
                  onChange={(e) => setDeliveryBody(e.target.value)}
                  rows={4}
                  placeholder="Deixe em branco para usar o template padrão."
                  className={cn(textareaCls(), "font-mono text-xs")}
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
            <span className="font-medium text-foreground">Enviar boleto por email ao cliente agora</span>
          </label>
        </div>

        <button
          onClick={handleSubmit}
          disabled={mutation.isPending || !formValid}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {mutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Gerando boleto...
            </>
          ) : (
            "Gerar boleto"
          )}
        </button>
      </div>

      <ResumoBoletoSidebar
        payerName={payerName}
        numericValor={numericValor}
        dueDate={dueDate}
        discount={discount}
        interest={interest}
        fine={fine}
        sendEmail={sendEmail}
        hasDelivery={hasDelivery}
      />
    </div>
  );
}

function ResumoBoletoSidebar({
  payerName,
  numericValor,
  dueDate,
  discount,
  interest,
  fine,
  sendEmail,
  hasDelivery,
}: {
  payerName: string;
  numericValor: number;
  dueDate: string;
  discount: DiscountState;
  interest: InterestState;
  fine: FineState;
  sendEmail: boolean;
  hasDelivery: boolean;
}) {
  return (
    <div className="hidden lg:block">
      <div className="sticky top-6 rounded-3xl border border-border bg-card p-6">
        <p className="mb-4 text-sm font-semibold text-foreground">Resumo do boleto</p>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Pagador</span>
            <span className="truncate font-medium text-foreground">{payerName.trim() || "—"}</span>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <span className="text-muted-foreground">Valor</span>
            <span className="tabular-nums font-medium text-foreground">{numericValor > 0 ? formatBRL(numericValor) : "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Vencimento</span>
            <span className="font-medium text-foreground">{dueDate ? formatDateBR(dueDate) : "—"}</span>
          </div>

          {(discount.on || interest.on || fine.on) && (
            <div className="space-y-2 border-t border-border pt-3">
              {discount.on && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Desconto</span>
                  <span className="text-right font-medium text-foreground">
                    {toNumber(discount.value) > 0 ? (discount.type === "FIXED" ? formatBRL(toNumber(discount.value)) : `${discount.value}%`) : "—"}
                    {" "}
                    <span className="text-xs text-muted-foreground">até {discount.days || 0}d antes</span>
                  </span>
                </div>
              )}
              {interest.on && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Juros ao mês</span>
                  <span className="font-medium text-foreground">{interest.percent ? `${interest.percent}%` : "—"}</span>
                </div>
              )}
              {fine.on && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Multa</span>
                  <span className="font-medium text-foreground">
                    {toNumber(fine.value) > 0 ? (fine.type === "FIXED" ? formatBRL(toNumber(fine.value)) : `${fine.value}%`) : "—"}
                  </span>
                </div>
              )}
            </div>
          )}

          {(sendEmail || hasDelivery) && (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {sendEmail && (
                <span className="rounded-full bg-lp-orange/10 px-2.5 py-1 text-[11px] font-semibold text-lp-orange">Enviar por email</span>
              )}
              {hasDelivery && (
                <span className="rounded-full bg-lp-orange/10 px-2.5 py-1 text-[11px] font-semibold text-lp-orange">Com entrega</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
