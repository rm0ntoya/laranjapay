import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, CheckCircle2, Loader2, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarCobrancaFn } from "@/lib/api/cobranca.functions";

export const Route = createFileRoute("/app/receber")({
  head: () => ({ meta: [{ title: "Receber via PIX — LaranjaPay" }] }),
  component: Receber,
});

function PseudoQR({ seed }: { seed: string }) {
  const size = 21;
  const cells: boolean[] = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = 0; i < size * size; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    cells.push((h >> 8) % 2 === 0);
  }
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <div
        className="grid gap-px"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 220, height: 220 }}
      >
        {cells.map((on, i) => {
          const r = Math.floor(i / size);
          const c = i % size;
          const finder = isFinder(r, c);
          return (
            <div
              key={i}
              className={cn(
                "h-full w-full",
                finder ? "bg-[#0f2a23]" : on ? "bg-[#0f3b30]" : "bg-transparent",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

function Receber() {
  const [step, setStep] = useState<"form" | "charge">("form");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [payerNome, setPayerNome] = useState("");
  const [payerDoc, setPayerDoc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [qrCode, setQrCode] = useState("");
  const [qrImage, setQrImage] = useState("");

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  const handleValorChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(
      digits
        ? formatBRL(Number(digits) / 100)
            .replace("R$", "")
            .trim()
        : "",
    );
  };

  const gerar = async () => {
    if (numericValor < 5) {
      setError("Valor mínimo é R$ 5,00.");
      return;
    }
    if (!payerNome.trim()) {
      setError("Informe o nome do pagador.");
      return;
    }
    const docDigits = payerDoc.replace(/\D/g, "");
    if (docDigits.length !== 11 && docDigits.length !== 14) {
      setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const cobranca = await criarCobrancaFn({
        data: {
          valorReais: numericValor,
          descricao: descricao || undefined,
          payerName: payerNome.trim(),
          payerDocument: docDigits,
        },
      });
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch {
      setError("Não foi possível gerar a cobrança. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrCode, { margin: 1, width: 220 })
      .then((url) => {
        if (!cancelled) setQrImage(url);
      })
      .catch(() => {
        if (!cancelled) setQrImage("");
      });
    return () => {
      cancelled = true;
    };
  }, [qrCode]);

  if (step === "charge") {
    return (
      <div className="mx-auto max-w-md space-y-5">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          {paid ? (
            <div className="space-y-3 py-6">
              <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
              <h2 className="text-xl font-bold text-foreground">Pagamento recebido!</h2>
              <p className="text-sm text-muted-foreground">
                Você recebeu{" "}
                <span className="font-semibold text-foreground">{formatBRL(numericValor)}</span>.
              </p>
              <Link
                to="/app"
                className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground"
              >
                Voltar ao início
              </Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Valor a receber</p>
              <p className="text-3xl font-bold tabular-nums text-foreground">
                {formatBRL(numericValor)}
              </p>
              {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
              <div className="mt-5 flex justify-center">
                {qrImage ? (
                  <div className="rounded-2xl border border-border bg-white p-4">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} />
                  </div>
                ) : (
                  <PseudoQR seed={qrCode || "laranajapay"} />
                )}
              </div>
              <div className="mt-5 text-left">
                <p className="mb-1.5 text-sm font-medium text-foreground">Código copia e cola</p>
                <div className="flex items-stretch gap-2">
                  <p className="min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
                    {qrCode}
                  </p>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(qrCode);
                      toast.success("Código copiado!");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
                  >
                    <Copy className="h-4 w-4" /> Copiar
                  </button>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-warning/15 py-2.5 text-sm font-medium text-warning-foreground">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando
                pagamento
              </div>
              <button
                onClick={() => setPaid(true)}
                className="mt-3 text-xs font-medium text-lp-orange hover:underline"
              >
                (Simular pagamento recebido)
              </button>
            </>
          )}
        </div>
        {!paid && (
          <button
            onClick={() => setStep("form")}
            className="mx-auto block text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Cancelar cobrança
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-success/15 text-success">
            <QrCode className="h-5 w-5" />
          </span>
          <h2 className="text-lg font-semibold text-foreground">Receber via PIX</h2>
        </div>

        <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
            R$
          </span>
          <input
            inputMode="numeric"
            value={valor}
            onChange={(e) => handleValorChange(e.target.value)}
            placeholder="0,00"
            className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
          />
        </div>
        {!error && <p className="mt-1.5 text-xs text-muted-foreground">Valor mínimo: R$ 5,00</p>}
        {error && (
          <p role="alert" className="mt-1.5 text-sm text-destructive">
            {error}
          </p>
        )}

        <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
          Nome do pagador
        </label>
        <input
          value={payerNome}
          onChange={(e) => setPayerNome(e.target.value)}
          placeholder="Ex.: João Silva"
          className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
        />

        <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
          CPF/CNPJ do pagador
        </label>
        <input
          inputMode="numeric"
          value={payerDoc}
          onChange={(e) => setPayerDoc(e.target.value)}
          placeholder="Ex.: 000.000.000-00"
          className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
        />

        <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">Descrição</label>
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Ex.: Pedido #123"
          className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Opcional — ajuda você a identificar esse recebimento depois.
        </p>

        <button
          onClick={gerar}
          disabled={loading}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Gerar cobrança"}
        </button>
      </div>
    </div>
  );
}
