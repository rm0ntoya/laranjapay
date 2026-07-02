import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Smartphone, Unplug, ImagePlus, Send } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  iniciarSessaoBroadcastFn,
  statusSessaoBroadcastFn,
  desconectarSessaoBroadcastFn,
  contarDestinatariosBroadcastWhatsappFn,
  criarBroadcastWhatsappFn,
  listarBroadcastsWhatsappFn,
} from "@/lib/api/admin-broadcast.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";

export const Route = createFileRoute("/admin/envio-em-massa")({
  head: () => ({ meta: [{ title: "Admin — Envio em Massa" }] }),
  component: EnvioEmMassa,
});

const STATUS_POLL_MS = 4000;
const QR_REFRESH_MS = 20000;
const BROADCAST_POLL_MS = 5000;

function statusLabel(status: string): string {
  if (status === "queued") return "Na fila";
  if (status === "sending") return "Enviando";
  if (status === "done") return "Concluído";
  if (status === "cancelled") return "Cancelado";
  return status;
}

function NovoDisparoWhatsapp() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [caption, setCaption] = useState("");
  const [imageAssetId, setImageAssetId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: eligible } = useQuery({
    queryKey: ["broadcast-whatsapp-eligible-count"],
    queryFn: () => contarDestinatariosBroadcastWhatsappFn(),
  });

  const { data: broadcasts, refetch: refetchBroadcasts } = useQuery({
    queryKey: ["broadcast-whatsapp-list"],
    queryFn: () => listarBroadcastsWhatsappFn(),
    refetchInterval: (query) => {
      const latest = query.state.data?.[0];
      return latest && latest.status !== "done" && latest.status !== "cancelled" ? BROADCAST_POLL_MS : false;
    },
  });
  const latestBroadcast = broadcasts?.[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const dataBase64 = (ev.target?.result as string).split(",")[1];
        const { id } = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
        setImageAssetId(id);
        setPreviewUrl(ev.target?.result as string);
      } catch {
        toast.error("Não foi possível enviar a imagem.");
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const criar = useMutation({
    mutationFn: () => criarBroadcastWhatsappFn({ data: { imageAssetId: imageAssetId!, caption: caption.trim() } }),
    onSuccess: () => {
      toast.success("Disparo criado! O envio acontece em lotes ao longo dos próximos minutos.");
      setCaption("");
      setImageAssetId(null);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      queryClient.invalidateQueries({ queryKey: ["broadcast-whatsapp-list"] });
      refetchBroadcasts();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao criar disparo"),
  });

  const canSend = !!imageAssetId && caption.trim().length > 0 && !uploading && !criar.isPending;
  const total = eligible?.total ?? 0;

  const handleSend = () => {
    if (!canSend) return;
    if (
      window.confirm(
        `Disparar essa foto + legenda pra ${total} usuário${total === 1 ? "" : "s"} com WhatsApp cadastrado? O envio é feito aos poucos, em lotes — não dá pra desfazer.`,
      )
    ) {
      criar.mutate();
    }
  };

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-xl border border-border p-6">
        <h2 className="text-sm font-semibold text-foreground">Novo disparo</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Foto + legenda, enviadas aos poucos (em lotes) pra todo usuário com WhatsApp cadastrado.
        </p>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row">
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex h-32 w-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : previewUrl ? (
                <img src={previewUrl} alt="Prévia da foto do disparo" className="h-full w-full rounded-lg object-cover" />
              ) : (
                <>
                  <ImagePlus className="h-6 w-6" />
                  <span className="text-xs">Escolher foto</span>
                </>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="flex-1 space-y-3">
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Legenda que vai junto com a foto..."
              rows={4}
              maxLength={2000}
              className="w-full resize-none rounded-lg border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-lp-orange"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!canSend}
              className="flex h-10 items-center gap-2 rounded-lg bg-gradient-brand px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Disparar pra {total} usuário{total === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      </div>

      {latestBroadcast && (
        <div className="rounded-xl border border-border p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Último disparo</h2>
            <span className="text-xs font-medium text-muted-foreground">{statusLabel(latestBroadcast.status)}</span>
          </div>
          <p className="mt-2 truncate text-sm text-muted-foreground">{latestBroadcast.caption}</p>
          <div className="mt-3 flex items-center gap-4 text-sm">
            <span className="text-foreground">
              {latestBroadcast.sentCount + latestBroadcast.failedCount}/{latestBroadcast.totalTargets} processados
            </span>
            <span className="text-emerald-600">{latestBroadcast.sentCount} enviados</span>
            {latestBroadcast.failedCount > 0 && (
              <span className="text-red-600">{latestBroadcast.failedCount} falharam</span>
            )}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-brand transition-all"
              style={{
                width: `${
                  latestBroadcast.totalTargets > 0
                    ? Math.round(
                        ((latestBroadcast.sentCount + latestBroadcast.failedCount) / latestBroadcast.totalTargets) * 100,
                      )
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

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

function WhatsappBroadcastPanel() {
  const { data: status } = useQuery({
    queryKey: ["admin-broadcast-whatsapp-status"],
    queryFn: () => statusSessaoBroadcastFn(),
  });
  const isConnected = status?.status === "connected";

  return (
    <div>
      <WhatsappBroadcastTab />
      {isConnected && <NovoDisparoWhatsapp />}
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
          <WhatsappBroadcastPanel />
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
