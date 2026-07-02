import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Smartphone, Unplug } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  iniciarSessaoBroadcastFn,
  statusSessaoBroadcastFn,
  desconectarSessaoBroadcastFn,
} from "@/lib/api/admin-broadcast.functions";

export const Route = createFileRoute("/admin/envio-em-massa")({
  head: () => ({ meta: [{ title: "Admin — Envio em Massa" }] }),
  component: EnvioEmMassa,
});

const STATUS_POLL_MS = 4000;
const QR_REFRESH_MS = 20000;

function WhatsappBroadcastTab() {
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [qrTs, setQrTs] = useState(() => Date.now());
  const qrIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: status, isLoading } = useQuery({
    queryKey: ["admin-broadcast-whatsapp-status"],
    queryFn: () => statusSessaoBroadcastFn(),
    refetchInterval: connecting ? STATUS_POLL_MS : false,
  });

  const isConnected = status?.status === "connected";

  const iniciar = useMutation({
    mutationFn: () => iniciarSessaoBroadcastFn(),
    onSuccess: () => {
      setConnecting(true);
      setQrTs(Date.now());
      queryClient.invalidateQueries({ queryKey: ["admin-broadcast-whatsapp-status"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao iniciar conexão"),
  });

  const desconectar = useMutation({
    mutationFn: () => desconectarSessaoBroadcastFn(),
    onSuccess: () => {
      setConnecting(false);
      toast.success("WhatsApp do envio em massa desconectado.");
      queryClient.invalidateQueries({ queryKey: ["admin-broadcast-whatsapp-status"] });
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
            <p className="text-sm font-semibold text-foreground">WhatsApp do envio em massa conectado</p>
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
            Abra o WhatsApp no número dedicado ao envio em massa, vá em Configurações → Aparelhos
            conectados → Conectar aparelho e escaneie o código abaixo.
          </p>
          <img
            src={`/api/admin/broadcast-whatsapp/qr?t=${qrTs}`}
            alt="QR code de conexão do WhatsApp de envio em massa"
            className="h-64 w-64 rounded-lg border border-border bg-white p-2"
          />
          <p className="text-xs text-muted-foreground">Aguardando leitura do QR code...</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground">
            <Smartphone className="h-8 w-8" />
          </div>
          <p className="text-sm text-muted-foreground">Nenhum número conectado pro envio em massa.</p>
          <p className="text-xs text-muted-foreground">
            Use um número de teste dedicado — não o número principal da plataforma nem um pessoal.
          </p>
          <button
            onClick={() => iniciar.mutate()}
            disabled={iniciar.isPending}
            className="h-10 rounded-lg bg-gradient-brand px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {iniciar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Conectar WhatsApp"}
          </button>
        </div>
      )}
    </div>
  );
}

function EnvioEmMassa() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Envio em Massa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Conecte o número de WhatsApp dedicado a disparos em massa. Esse número é independente do
          número compartilhado da plataforma e dos números próprios (BYON) dos usuários.
        </p>
      </div>

      <Tabs defaultValue="whatsapp">
        <TabsList>
          <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
          <TabsTrigger value="email" disabled>
            Email
          </TabsTrigger>
        </TabsList>
        <TabsContent value="whatsapp">
          <WhatsappBroadcastTab />
        </TabsContent>
        <TabsContent value="email">
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Em breve.
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
