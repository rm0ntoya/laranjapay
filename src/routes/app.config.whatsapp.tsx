import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Smartphone, Unplug } from "lucide-react";
import {
  iniciarConexaoWhatsappFn,
  statusConexaoWhatsappFn,
  desconectarWhatsappFn,
} from "@/lib/api/user-whatsapp.functions";

const STATUS_POLL_MS = 4000;
const QR_REFRESH_MS = 20000;

function WhatsappPage() {
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [qrTs, setQrTs] = useState(() => Date.now());
  const qrIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: status, isLoading } = useQuery({
    queryKey: ["user-whatsapp-status"],
    queryFn: () => statusConexaoWhatsappFn(),
    refetchInterval: connecting ? STATUS_POLL_MS : false,
  });

  const isConnected = status?.status === "connected";

  const iniciar = useMutation({
    mutationFn: () => iniciarConexaoWhatsappFn(),
    onSuccess: () => {
      setConnecting(true);
      setQrTs(Date.now());
      queryClient.invalidateQueries({ queryKey: ["user-whatsapp-status"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao iniciar conexão"),
  });

  const desconectar = useMutation({
    mutationFn: () => desconectarWhatsappFn(),
    onSuccess: () => {
      setConnecting(false);
      toast.success("WhatsApp desconectado.");
      queryClient.invalidateQueries({ queryKey: ["user-whatsapp-status"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao desconectar"),
  });

  useEffect(() => {
    if (isConnected) {
      setConnecting(false);
    }
  }, [isConnected]);

  useEffect(() => {
    if (!connecting) {
      if (qrIntervalRef.current) {
        clearInterval(qrIntervalRef.current);
        qrIntervalRef.current = null;
      }
      return;
    }
    qrIntervalRef.current = setInterval(() => setQrTs(Date.now()), QR_REFRESH_MS);
    return () => {
      if (qrIntervalRef.current) {
        clearInterval(qrIntervalRef.current);
        qrIntervalRef.current = null;
      }
    };
  }, [connecting]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Meu WhatsApp</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Conecte seu próprio número de WhatsApp para enviar cobranças em nome do seu negócio, em vez de
          usar o número compartilhado da plataforma.
        </p>
      </div>

      <div className="rounded-xl border border-border p-6">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : isConnected ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-lp-orange-light/20 text-lp-orange">
              <Smartphone className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">WhatsApp conectado</p>
              {status?.phoneDisplay && (
                <p className="mt-1 text-sm text-muted-foreground">{status.phoneDisplay}</p>
              )}
            </div>
            <button
              onClick={() => desconectar.mutate()}
              disabled={desconectar.isPending}
              className="mt-2 flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"
            >
              {desconectar.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unplug className="h-4 w-4" />
              )}
              Desconectar
            </button>
          </div>
        ) : connecting ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              Abra o WhatsApp no seu celular, vá em Configurações → Aparelhos conectados → Conectar
              aparelho e escaneie o código abaixo.
            </p>
            <img
              src={`/api/user-whatsapp/qr?t=${qrTs}`}
              alt="QR code de conexão do WhatsApp"
              className="h-64 w-64 rounded-lg border border-border bg-white p-2"
            />
            <p className="text-xs text-muted-foreground">Aguardando leitura do QR code...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground">
              <Smartphone className="h-8 w-8" />
            </div>
            <p className="text-sm text-muted-foreground">Nenhum número conectado.</p>
            <button
              onClick={() => iniciar.mutate()}
              disabled={iniciar.isPending}
              className="h-10 rounded-lg bg-gradient-brand px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {iniciar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Conectar meu WhatsApp"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/app/config/whatsapp")({
  component: WhatsappPage,
});
