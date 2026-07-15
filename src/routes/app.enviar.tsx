import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Check, CheckCircle2, Loader2, Zap, Gem, Landmark, ShieldCheck } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarEnvioFn, consultarChavePixFn } from "@/lib/api/envio.functions";
import { status2faFn } from "@/lib/api/two-factor.functions";
import { isAmbiguousPixKey } from "@/domain/pix";
import { getSendableWalletsFn } from "@/lib/api/wallets.functions";
import type { WalletId } from "@/lib/payments/types";
import { SecurityKeypad } from "@/components/security/SecurityKeypad";
import { SkeletonBlock } from "@/components/ui-pro/SkeletonBlock";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { PageHeader } from "@/components/ui-pro/PageHeader";

export const Route = createFileRoute("/app/enviar")({
  head: () => ({ meta: [{ title: "Enviar via PIX — LaranjaPay" }] }),
  component: Enviar,
});

/** Heurística simples de tipo de chave PIX a partir do valor digitado. */
type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";
function detectPixKeyType(chave: string): PixKeyType {
  const trimmed = chave.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.includes("@")) return "email";
  if (/^\+?\d{10,11}$/.test(digits) && trimmed.match(/[\d().\-\s+]+/)?.[0] === trimmed) return "phone";
  if (digits.length === 11 && digits === trimmed.replace(/[.\-]/g, "")) return "cpf";
  if (digits.length === 14 && digits === trimmed.replace(/[.\-/]/g, "")) return "cnpj";
  return "random";
}

/** Rótulo pt-BR pro chip de tipo de chave detectado — só apresentação, mesma taxonomia da detecção acima. */
const PIX_KEY_TYPE_LABEL: Record<ReturnType<typeof detectPixKeyType>, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  random: "Chave aleatória",
};

/** Taxa estimada de envio exibida antes da confirmação — mesma estimativa fixa usada no
 *  modal "Enviar dinheiro" do dashboard; o valor final é o que o backend calcula e confirma. */
const TAXA_ESTIMADA = 1.99;

const STEPS = ["Destinatário", "Valor", "Revisão"] as const;

function Stepper({ step }: { step: number }) {
  return (
    <div className="mb-6 flex items-center">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const isActive = step === n;
        const isDone = step > n;
        return (
          <div key={label} className={cn("flex items-center", n < STEPS.length && "flex-1")}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
                  isActive || isDone
                    ? "bg-gradient-brand text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground",
                )}
              >
                {isDone ? <Check className="h-4 w-4" /> : n}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-[11px] font-medium",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
            </div>
            {n < STEPS.length && (
              <div className={cn("mx-2 h-0.5 flex-1 rounded-full", isDone ? "bg-gradient-brand" : "bg-muted")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

const WALLET_ICON: Record<WalletId, typeof Zap> = {
  onlyup: Zap,
  ggpix: Gem,
  asaas: Landmark,
};

/** Saldo real da carteira selecionada — vem de `getSendableWalletsFn` (já traz
 *  `saldoCents` por carteira), sem fetch adicional. */
function CarteiraBalanceCard({ walletLabel, saldoCents }: { walletLabel: string; saldoCents: number }) {
  return (
    <div className="mb-5 flex items-center justify-between rounded-2xl border border-border bg-lp-orange/5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange">
          <Zap className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs text-muted-foreground">Enviando de</p>
          <p className="text-sm font-semibold text-foreground">{walletLabel}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-xs text-muted-foreground">Saldo disponível</p>
        <p className="text-sm font-bold tabular-nums text-foreground">{formatBRL(saldoCents / 100)}</p>
      </div>
    </div>
  );
}

/** Seletor de carteira de saque — só aparece no step 1 (antes de a chave PIX ser
 *  definida); nos steps seguintes a carteira já escolhida só é exibida (via
 *  `CarteiraBalanceCard`), sem opção de troca, pra não invalidar a prévia de taxa/valor. */
function WalletSelector({
  wallets,
  selected,
  onSelect,
}: {
  wallets: Array<{ id: WalletId; label: string; enabled?: boolean }>;
  selected: WalletId;
  onSelect: (id: WalletId) => void;
}) {
  return (
    <div className="mb-4">
      <p className="mb-2 text-sm font-medium text-foreground">Carteira de envio</p>
      <div className="flex flex-wrap gap-2">
        {wallets.map((w) => {
          const Icon = WALLET_ICON[w.id];
          const isSelected = selected === w.id;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => onSelect(w.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium transition-colors",
                isSelected
                  ? "border-lp-orange bg-lp-orange/5 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-muted-foreground/40",
              )}
            >
              <Icon className="h-4 w-4" />
              {w.label}
              {w.enabled === false && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Só saque
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Resumo ao vivo — coluna lateral fixa no desktop (só aparece quando há algo pra
 *  resumir, evitando um card vazio no step 1 sem destinatário/valor ainda). */
function ResumoSidebar({
  walletLabel,
  nome,
  chave,
  tipoChave,
  numericValor,
}: {
  walletLabel: string;
  nome: string;
  chave: string;
  tipoChave: ReturnType<typeof detectPixKeyType>;
  numericValor: number;
}) {
  const total = numericValor > 0 ? numericValor + TAXA_ESTIMADA : 0;
  return (
    <div className="hidden lg:block">
      <div className="sticky top-6 rounded-3xl border border-border bg-card p-6">
        <p className="mb-4 text-sm font-semibold text-foreground">Resumo do envio</p>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Carteira</span>
            <span className="font-medium text-foreground">{walletLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Destinatário</span>
            <span className="truncate font-medium text-foreground">{nome || "—"}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Chave PIX</span>
            {chave.trim() ? (
              <span className="flex items-center gap-1.5 truncate">
                <span className="truncate font-medium text-foreground">{chave}</span>
                <span className="shrink-0 rounded-full bg-lp-orange/10 px-1.5 py-0.5 text-[10px] font-semibold text-lp-orange">
                  {PIX_KEY_TYPE_LABEL[tipoChave]}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <span className="text-muted-foreground">Valor</span>
            <span className="tabular-nums font-medium text-foreground">
              {numericValor > 0 ? formatBRL(numericValor) : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Taxa estimada</span>
            <span className="tabular-nums text-foreground">
              {numericValor > 0 ? formatBRL(TAXA_ESTIMADA) : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <span className="font-medium text-foreground">Total a debitar</span>
            <span className="text-lg font-bold tabular-nums text-foreground">
              {total > 0 ? formatBRL(total) : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Enviar() {
  const [step, setStep] = useState(1);
  const [wallet, setWallet] = useState<WalletId>('asaas');
  const [nome, setNome] = useState("");
  const [chave, setChave] = useState("");
  const [valor, setValor] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [pin, setPin] = useState("");
  const [totp, setTotp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [done, setDone] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const { data: activeWalletsData, isLoading: walletsLoading } = useQuery({
    queryKey: ['sendable-wallets'],
    queryFn: () => getSendableWalletsFn(),
  });
  const activeWallets = activeWalletsData ?? [];
  const walletMeta = activeWallets.find((w) => w.id === wallet);

  // Se a carteira selecionada sumiu da lista (admin desligou e não tinha saldo, ou
  // saldo zerou), reseta pra primeira habilitada; se nenhuma habilitada (só
  // desativada-com-saldo sobrando), usa a primeira da lista mesmo assim.
  useEffect(() => {
    if (walletsLoading) return;
    if (activeWallets.length === 0) return;
    if (!activeWallets.some((w) => w.id === wallet)) {
      setWallet((activeWallets.find((w) => w.enabled) ?? activeWallets[0]).id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletsLoading, activeWallets, wallet]);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const saldoDisponivel = (walletMeta?.saldoCents ?? 0) / 100;

  // Chave de 11 dígitos pode ser celular OU CPF — o usuário É OBRIGADO a dizer qual
  // antes de continuar; o tipo escolhido é consultado primeiro e o outro fica de
  // fallback automático no servidor.
  const [tipoEscolhido, setTipoEscolhido] = useState<'PHONE' | 'CPF' | null>(null);
  const chaveAmbigua = isAmbiguousPixKey(chave);
  const tipoChave: PixKeyType = chaveAmbigua && tipoEscolhido
    ? (tipoEscolhido === 'PHONE' ? 'phone' : 'cpf')
    : detectPixKeyType(chave);

  // Consulta DICT (nome/banco do dono da chave) no Continuar do step 1 — sempre via
  // Asaas. found:false bloqueia; found:null (limite/indisponível) degrada com aviso.
  type DictResult = Awaited<ReturnType<typeof consultarChavePixFn>>;
  const [dictResult, setDictResult] = useState<DictResult | null>(null);
  const consultaMutation = useMutation({
    mutationFn: (c: string) =>
      consultarChavePixFn({ data: { chave: c, ...(chaveAmbigua && tipoEscolhido ? { tipo: tipoEscolhido } : {}) } }),
    onSuccess: (r: DictResult) => {
      setDictResult(r);
      if (r.found === true) {
        setNome(r.ownerName);
        setStep(2);
      } else if (r.found === null) {
        setNome("");
        setStep(2); // degradado: pede o nome no step 2
      }
      // found === false: fica no step 1 com o erro inline
    },
    onError: () => {
      setDictResult({ found: null, reason: "UNAVAILABLE" } as DictResult);
      setNome("");
      setStep(2);
    },
  });

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };

  // Disparado pelo SecurityKeypad ao completar os 6 dígitos — equivalente ao antigo
  // clique em "Confirmar envio", só que acionado automaticamente pelo teclado dedicado.
  const onPinComplete = (code: string) => {
    setPin(code);
    if (code.length !== 6) {
      setError("Esta é a senha de 6 dígitos definida nas configurações de segurança.");
      return;
    }
    // gera a idempotencyKey uma única vez por fluxo de confirmação,
    // para que uma nova tentativa do mesmo envio reutilize a mesma chave
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setConfirmOpen(true);
  };

  // Confirmação do modal "Confirmar envio?" — só aqui checa 2FA (não no PIN nem antes),
  // pra não atrasar a etapa do teclado com uma chamada de rede. Se 2FA ativo, manda pra
  // etapa dedicada (step 4) em vez de enviar sem o código, que o backend sempre exige.
  const handleConfirmar = async () => {
    setConfirmOpen(false);
    let enabled = false;
    try {
      enabled = (await status2faFn()).enabled;
    } catch {
      enabled = false;
    }
    if (enabled) {
      setTotp("");
      setError("");
      setStep(4);
    } else {
      void finalizar(undefined);
    }
  };

  const finalizar = async (totpCode: string | undefined) => {
    setLoading(true);
    setError("");
    try {
      await criarEnvioFn({
        data: {
          valorReais: numericValor,
          pixKey: chave,
          pixKeyType: tipoChave,
          recipientName: nome.trim(),
          securityKey: pin,
          ...(totpCode ? { totpToken: totpCode } : {}),
          idempotencyKey: idempotencyKeyRef.current!,
          wallet,
        },
      });
      setLoading(false);
      setDone(true);
    } catch (err) {
      setLoading(false);
      // permite uma nova tentativa gerar uma nova idempotencyKey apenas se o
      // erro não for transitório — mantemos a mesma chave para retries seguros
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;
      if (code === "TOTP_REQUIRED" || code === "TOTP_INVALID") {
        setError(code === "TOTP_REQUIRED" ? "Digite o código do seu app autenticador." : "Código 2FA inválido.");
        setTotp("");
        setStep(4);
      } else if (code === "SECURITY_KEY_INVALID") {
        setError("Chave de segurança incorreta.");
        setStep(3);
      } else if (code === "NOT_VERIFIED") {
        setError("Verificação de identidade pendente.");
        setStep(3);
      } else if (code === "PAYMENT_REJECTED" || code === "PAYMENT_PROVIDER_ERROR" || code === "PAYMENT_UNKNOWN_STATUS") {
        setError(message ?? "Não foi possível concluir o envio.");
        setStep(3);
        // pagamento falhou/foi revertido — uma nova tentativa deve gerar nova chave
        idempotencyKeyRef.current = null;
      } else if (code === "INSUFFICIENT_FUNDS") {
        setError("Saldo insuficiente para esta transferência.");
        setStep(3);
      } else if (code === "INVALID_AMOUNT" || code === "INVALID_RECIPIENT") {
        setError(message ?? "Dados do envio inválidos.");
        setStep(3);
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? "Não foi possível concluir o envio. Tente novamente.");
        setStep(3);
      }
    }
  };

  if (walletsLoading) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Enviar via PIX" subtitle="Transferência instantânea." />
        <div className="mt-6 space-y-3 rounded-3xl border border-border bg-card p-6">
          <SkeletonBlock variant="line" width="40%" height="1rem" />
          <SkeletonBlock variant="line" width="100%" height="3rem" />
          <SkeletonBlock variant="line" width="70%" height="1rem" />
        </div>
      </div>
    );
  }

  if (activeWallets.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Enviar via PIX" subtitle="Transferência instantânea." />
        <div className="mt-6">
          <EmptyState
            title="Envios temporariamente indisponíveis."
            description="Nenhuma carteira de envio está ativa no momento. Tente novamente em instantes."
          />
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
          <h2 className="mt-3 text-xl font-bold text-foreground">PIX enviado com sucesso!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(numericValor)} para {nome}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link to="/app/extrato" className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
              Ver no extrato
            </Link>
            <Link to="/app" className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
              Voltar ao início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Enviar via PIX" subtitle="Transferência instantânea." />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none">
          <div className="rounded-3xl border border-border bg-card p-6">
            <div className="mb-5 flex items-center gap-3">
              {step > 1 ? (
                <button onClick={() => { setStep(step - 1); setError(""); }} aria-label="Voltar" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted">
                  <ArrowLeft className="h-5 w-5" />
                </button>
              ) : (
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
                  <ArrowUpRight className="h-5 w-5" />
                </span>
              )}
              <div>
                <h2 className="text-lg font-semibold text-foreground">Enviar via PIX</h2>
                <p className="text-xs text-muted-foreground">Transferência instantânea</p>
              </div>
            </div>

            <Stepper step={step} />

            <CarteiraBalanceCard
              walletLabel={walletMeta?.label ?? activeWallets[0]?.label ?? 'PIX Principal'}
              saldoCents={walletMeta?.saldoCents ?? activeWallets[0]?.saldoCents ?? 0}
            />

            {step === 1 && (
              <div className="space-y-4">
                <WalletSelector wallets={activeWallets} selected={wallet} onSelect={setWallet} />
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">Chave PIX</label>
                  <input
                    value={chave}
                    onChange={(e) => { setChave(e.target.value); setDictResult(null); setTipoEscolhido(null); }}
                    placeholder="CPF, e-mail, telefone..."
                    className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                  />
                  {chave.trim() ? (
                    !chaveAmbigua && (
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-lp-orange/10 px-3 py-1 text-xs font-semibold text-lp-orange">
                        {PIX_KEY_TYPE_LABEL[tipoChave]}
                      </span>
                    )
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">CPF, CNPJ, e-mail, telefone ou chave aleatória</p>
                  )}
                  {chaveAmbigua && (
                    <div className="mt-2">
                      <p className="text-xs font-medium text-foreground">Essa chave é um telefone ou um CPF?</p>
                      <div className="mt-1.5 flex gap-2">
                        {([['PHONE', 'Telefone'], ['CPF', 'CPF']] as const).map(([t, label]) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => { setTipoEscolhido(t); setDictResult(null); }}
                            className={`h-9 flex-1 rounded-xl border text-xs font-semibold transition-colors ${
                              tipoEscolhido === t
                                ? 'border-lp-orange bg-lp-orange/10 text-lp-orange'
                                : 'border-border bg-background text-muted-foreground hover:border-lp-orange-light/60'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {dictResult?.found === false && (
                    <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                      Chave Pix não encontrada — confira e tente novamente.
                    </p>
                  )}
                </div>
                <button
                  onClick={() => chave.trim() && (!chaveAmbigua || tipoEscolhido) && consultaMutation.mutate(chave.trim())}
                  disabled={!chave.trim() || (chaveAmbigua && !tipoEscolhido) || consultaMutation.isPending}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {consultaMutation.isPending ? "Consultando chave…" : "Continuar"}
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                {dictResult?.found === true ? (
                  <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-foreground">{dictResult.ownerName}</p>
                      <span className="shrink-0 rounded-full bg-lp-orange/10 px-2.5 py-0.5 text-[11px] font-semibold text-lp-orange">
                        {PIX_KEY_TYPE_LABEL[tipoChave]}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {dictResult.ownerDocument && <p>Documento: {dictResult.ownerDocument}</p>}
                      {dictResult.bankName && <p>Banco: {dictResult.bankName}</p>}
                      <p className="truncate">Chave: {chave}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border border-yellow-500/40 bg-yellow-500/10 p-3">
                      <p className="text-xs text-yellow-600 dark:text-yellow-400">
                        {dictResult?.found === null && dictResult.reason === "RATE_LIMITED"
                          ? "Muitas consultas agora — não foi possível confirmar os dados do destinatário. Confira a chave e informe o nome."
                          : "Não foi possível consultar os dados do destinatário. Confira a chave e informe o nome."}
                      </p>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-foreground">Nome completo do destinatário</label>
                      <input
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        placeholder="Ex.: Carlos Mendes Silva"
                        className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">R$</span>
                    <input
                      inputMode="numeric"
                      value={valor}
                      onChange={(e) => handleValor(e.target.value)}
                      placeholder="0,00"
                      className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Saldo disponível: {formatBRL(saldoDisponivel)}</p>
                  {numericValor > saldoDisponivel && (
                    <p role="alert" className="mt-1 text-sm text-destructive">Saldo insuficiente para esta transferência.</p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">Mensagem</label>
                  <input
                    value={mensagem}
                    onChange={(e) => setMensagem(e.target.value)}
                    placeholder="Opcional"
                    className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                  />
                </div>
                <button
                  onClick={() =>
                    numericValor >= 0.01 && numericValor <= saldoDisponivel &&
                    (dictResult?.found === true || nome.trim().length >= 3) && setStep(3)
                  }
                  disabled={
                    numericValor < 0.01 || numericValor > saldoDisponivel ||
                    (dictResult?.found !== true && nome.trim().length < 3)
                  }
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Continuar
                </button>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                {dictResult?.found === true && (
                  <div className="rounded-2xl border border-border bg-muted/40 p-4">
                    <p className="text-sm font-semibold text-foreground">{dictResult.ownerName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {dictResult.bankName}
                      {dictResult.ownerDocument ? ` · ${dictResult.ownerDocument}` : ""}
                    </p>
                  </div>
                )}
                {dictResult?.found === null && (
                  <div className="rounded-2xl border border-yellow-500/40 bg-yellow-500/10 p-3">
                    <p className="text-xs text-yellow-600 dark:text-yellow-400">
                      {dictResult.reason === "RATE_LIMITED"
                        ? "Muitas consultas agora — não foi possível confirmar os dados do destinatário. Confira a chave antes de enviar."
                        : "Não foi possível consultar os dados do destinatário. Confira a chave antes de enviar."}
                    </p>
                  </div>
                )}
                <div className="rounded-2xl border border-border bg-muted/40 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Para</span>
                    <span className="font-semibold text-foreground">{nome}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Chave PIX</span>
                    <span className="flex items-center gap-1.5 truncate font-medium text-foreground">
                      <span className="truncate">{chave}</span>
                      <span className="shrink-0 rounded-full bg-lp-orange/10 px-2 py-0.5 text-[10px] font-semibold text-lp-orange">
                        {PIX_KEY_TYPE_LABEL[tipoChave]}
                      </span>
                    </span>
                  </div>
                  {mensagem && (
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Mensagem</span>
                      <span className="text-foreground">{mensagem}</span>
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Valor</span>
                    <span className="text-xl font-bold tabular-nums text-foreground">{formatBRL(numericValor)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Taxa estimada</span>
                    <span className="tabular-nums text-foreground">{formatBRL(TAXA_ESTIMADA)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                    <span className="text-sm font-medium text-foreground">Total a debitar</span>
                    <span className="text-lg font-bold tabular-nums text-foreground">{formatBRL(numericValor + TAXA_ESTIMADA)}</span>
                  </div>
                  <button onClick={() => setStep(2)} className="mt-3 text-xs font-medium text-lp-orange hover:underline">
                    Revisar
                  </button>
                </div>

                {loading ? (
                  <div className="grid place-items-center gap-3 py-8 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-lp-orange-light" />
                    <p className="text-sm font-medium text-foreground">Processando envio…</p>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-center text-sm font-medium text-foreground">Chave de segurança</label>
                    <p className="mb-3 text-center text-xs text-muted-foreground">
                      Senha de 6 dígitos definida nas configurações de segurança.
                    </p>
                    <SecurityKeypad onComplete={onPinComplete} error={error || null} />
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Autenticação em duas etapas</p>
                    <p className="text-xs text-muted-foreground">Código do seu aplicativo autenticador</p>
                  </div>
                </div>
                {loading ? (
                  <div className="grid place-items-center gap-3 py-8 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-lp-orange-light" />
                    <p className="text-sm font-medium text-foreground">Processando envio…</p>
                  </div>
                ) : (
                  <>
                    <input
                      autoFocus
                      inputMode="numeric"
                      value={totp}
                      maxLength={6}
                      onChange={(e) => { setTotp(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                      placeholder="000000"
                      className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                    />
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <button
                      onClick={() => {
                        if (totp.length < 6) { setError("Informe o código de 6 dígitos."); return; }
                        void finalizar(totp);
                      }}
                      className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
                    >
                      Confirmar envio
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <ResumoSidebar
          walletLabel={walletMeta?.label ?? activeWallets[0]?.label ?? 'PIX Principal'}
          nome={nome}
          chave={chave}
          tipoChave={tipoChave}
          numericValor={numericValor}
        />
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setConfirmOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated">
            <h3 className="text-lg font-semibold text-foreground">Confirmar envio?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Enviar <span className="font-semibold text-foreground">{formatBRL(numericValor)}</span> para {nome}? Esta ação não pode ser desfeita.
            </p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setConfirmOpen(false)} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
                Cancelar
              </button>
              <button onClick={handleConfirmar} className="h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
