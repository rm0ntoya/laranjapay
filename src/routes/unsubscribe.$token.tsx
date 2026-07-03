import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { unsubscribeEmailFn } from "@/lib/api/unsubscribe.functions";

export const Route = createFileRoute("/unsubscribe/$token")({
  head: () => ({ meta: [{ title: "Descadastro — LaranjaPay" }] }),
  component: UnsubscribePage,
});

type PageStatus = "loading" | "ok" | "invalid";

function UnsubscribePage() {
  const { token } = Route.useParams();
  const [status, setStatus] = useState<PageStatus>("loading");

  // Rota pública, sem auth, idempotente: um clique já desativa opted_out_email —
  // revisitar o mesmo link (ou clicar duas vezes) sempre chega no mesmo estado "ok",
  // nunca dá erro (ver unsubscribeEmail no service, que é um UPDATE simples).
  useEffect(() => {
    let cancelled = false;
    unsubscribeEmailFn({ data: { token } })
      .then((r) => {
        if (!cancelled) setStatus(r.status);
      })
      .catch(() => {
        if (!cancelled) setStatus("invalid");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="grid min-h-dvh place-items-center bg-zinc-50 px-6">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        {status === "loading" && (
          <div className="flex flex-col items-center gap-3 py-4">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            <p className="text-sm text-zinc-500">Processando seu pedido...</p>
          </div>
        )}

        {status === "ok" && (
          <div className="flex flex-col items-center gap-2 py-2">
            <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            <p className="text-lg font-semibold text-zinc-900">Descadastro concluído</p>
            <p className="mt-1 text-sm text-zinc-500">
              Você não vai mais receber emails promocionais da LaranjaPay. Você continua
              recebendo emails transacionais (recibos, avisos de segurança etc.).
            </p>
          </div>
        )}

        {status === "invalid" && (
          <div className="flex flex-col items-center gap-2 py-2">
            <XCircle className="h-10 w-10 text-red-500" />
            <p className="text-lg font-semibold text-zinc-900">Link inválido</p>
            <p className="mt-1 text-sm text-zinc-500">
              Este link de descadastro não é válido ou está incompleto.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
