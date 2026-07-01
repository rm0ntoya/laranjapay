import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check, CheckCircle2, Clock, XCircle, Loader2 } from "lucide-react";
import { getCobrancaWhatsappStatusPublicFn } from "@/lib/api/cobranca-whatsapp.functions";

export const Route = createFileRoute("/cobranca-whatsapp/$id")({
  head: () => ({ meta: [{ title: "Cobrança PIX — LaranjaPay" }] }),
  component: CobrancaWhatsappStatusPage,
});

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

function StatusBadge({ status }: { status: "pending" | "paid" | "expired" }) {
  if (status === "paid") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-600">
        <CheckCircle2 className="h-3.5 w-3.5" /> Pago
      </span>
    );
  }
  if (status === "expired") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-600">
        <XCircle className="h-3.5 w-3.5" /> Expirado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600">
      <Clock className="h-3.5 w-3.5" /> Aguardando pagamento
    </span>
  );
}

function CobrancaWhatsappStatusPage() {
  const { id } = Route.useParams();
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<"pending" | "paid" | "expired" | "not_found" | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["cobranca-whatsapp-status", id],
    queryFn: () => getCobrancaWhatsappStatusPublicFn({ data: { id } }),
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "pending" || s === undefined ? 4500 : false;
    },
  });

  useEffect(() => {
    if (data?.status) setStatus(data.status);
  }, [data?.status]);

  if (isLoading && !data) {
    return (
      <div className="grid min-h-dvh place-items-center bg-zinc-50">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  if (!data || data.status === "not_found") {
    return (
      <div className="grid min-h-dvh place-items-center bg-zinc-50 px-6">
        <div className="max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <XCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
          <p className="text-lg font-semibold text-zinc-900">Cobrança não encontrada</p>
          <p className="mt-1 text-sm text-zinc-500">Verifique o link recebido por WhatsApp.</p>
        </div>
      </div>
    );
  }

  // Reaproveita o mesmo endpoint público de QR code do "Cobrar por Email" — não
  // depende do canal de origem, só do id da cobrança.
  const qrImageUrl = `/api/cobranca-email/${id}/qrcode`;
  const showPixSection = status === "pending";

  return (
    <div className="min-h-dvh bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            {data.merchantName} está te cobrando
          </p>
          <p className="mt-2 text-4xl font-bold text-zinc-900">{brl(data.valorReais)}</p>
          {data.descricao && <p className="mt-1 text-sm text-zinc-500">{data.descricao}</p>}
        </div>

        <div className="mb-6 flex justify-center">
          <StatusBadge status={status && status !== "not_found" ? status : "pending"} />
        </div>

        {status === "paid" && (
          <div className="grid place-items-center gap-2 py-6 text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-500" />
            <p className="text-lg font-semibold text-zinc-900">Pagamento confirmado!</p>
            <p className="text-sm text-zinc-500">Obrigado. Você já pode fechar esta página.</p>
          </div>
        )}

        {status === "expired" && (
          <div className="grid place-items-center gap-2 py-6 text-center">
            <XCircle className="h-14 w-14 text-red-500" />
            <p className="text-lg font-semibold text-zinc-900">Este PIX expirou</p>
            <p className="text-sm text-zinc-500">Peça uma nova cobrança para {data.merchantName}.</p>
          </div>
        )}

        {showPixSection && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <img
                src={qrImageUrl}
                alt="QR Code PIX"
                width={220}
                height={220}
                className="rounded-2xl border border-zinc-200 bg-white p-3"
              />
            </div>
            <div className="rounded-xl bg-zinc-100 p-4">
              <p className="break-all font-mono text-xs text-zinc-600">{data.qrCode}</p>
            </div>
            <button
              onClick={() => {
                if (data.qrCode) navigator.clipboard?.writeText(data.qrCode);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 py-3.5 text-sm font-bold text-white transition-colors hover:bg-zinc-800"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copiado!" : "Copiar código PIX"}
            </button>
            <p className="flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento · expira em {data.expiresAt}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
