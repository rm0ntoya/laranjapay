import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Smartphone, Unplug, ImagePlus, Send, Mail } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";
import type { WhatsappBroadcast, EmailBroadcast } from "@/db/schema/broadcasts";
import {
  iniciarSessaoBroadcastFn,
  statusSessaoBroadcastFn,
  desconectarSessaoBroadcastFn,
  contarDestinatariosBroadcastWhatsappFn,
  criarBroadcastWhatsappFn,
  listarBroadcastsWhatsappFn,
  contarDestinatariosBroadcastEmailFn,
  previewBroadcastEmailFn,
  criarBroadcastEmailFn,
  listarBroadcastsEmailFn,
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

function formatBroadcastDate(date: Date | string): string {
  return new Date(date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

const whatsappBroadcastColumns: DataTableColumn<WhatsappBroadcast>[] = [
  {
    id: "caption",
    header: "Mensagem",
    cell: (row) => <span className="line-clamp-2 max-w-xs">{row.caption}</span>,
  },
  {
    id: "recipients",
    header: "Destinatários",
    align: "right",
    sortValue: (row) => row.totalTargets,
    cell: (row) => (
      <span>
        {row.sentCount + row.failedCount}/{row.totalTargets}
      </span>
    ),
  },
  {
    id: "status",
    header: "Status",
    sortValue: (row) => row.status,
    cell: (row) => <span>{statusLabel(row.status)}</span>,
  },
  {
    id: "createdAt",
    header: "Data",
    sortValue: (row) => row.createdAt,
    cell: (row) => <span>{formatBroadcastDate(row.createdAt)}</span>,
  },
];

const emailBroadcastColumns: DataTableColumn<EmailBroadcast>[] = [
  {
    id: "subject",
    header: "Assunto",
    cell: (row) => <span className="line-clamp-2 max-w-xs">{row.subject}</span>,
  },
  {
    id: "recipients",
    header: "Destinatários",
    align: "right",
    sortValue: (row) => row.totalTargets,
    cell: (row) => (
      <span>
        {row.sentCount + row.failedCount}/{row.totalTargets}
      </span>
    ),
  },
  {
    id: "status",
    header: "Status",
    sortValue: (row) => row.status,
    cell: (row) => <span>{statusLabel(row.status)}</span>,
  },
  {
    id: "createdAt",
    header: "Data",
    sortValue: (row) => row.createdAt,
    cell: (row) => <span>{formatBroadcastDate(row.createdAt)}</span>,
  },
];

/** Limite real do backend (`src/services/link-asset.ts` MAX_BYTES) é 1 MB — fotos de
 *  celular corriqueiramente passam disso, e o upload falhava sem indicar o motivo.
 *  Redimensiona/comprime no navegador antes de enviar, com folga (900 KB) pro
 *  overhead do base64/JSON. */
const MAX_UPLOAD_BYTES = 900_000;
const MAX_DIMENSION_PX = 1600;

async function compressImageForUpload(file: File): Promise<{ mime: "image/jpeg"; dataUrl: string; bytes: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  let quality = 0.85;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  let bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
  while (bytes > MAX_UPLOAD_BYTES && quality > 0.4) {
    quality -= 0.15;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
  }
  if (bytes > MAX_UPLOAD_BYTES) throw new Error("imagem muito grande mesmo após compressão — tente uma foto menor");
  return { mime: "image/jpeg", dataUrl, bytes };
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

  const { data: broadcasts, isLoading: broadcastsLoading, refetch: refetchBroadcasts } = useQuery({
    queryKey: ["broadcast-whatsapp-list"],
    queryFn: () => listarBroadcastsWhatsappFn(),
    refetchInterval: (query) => {
      const latest = query.state.data?.[0];
      return latest && latest.status !== "done" && latest.status !== "cancelled" ? BROADCAST_POLL_MS : false;
    },
  });
  const latestBroadcast = broadcasts?.[0];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { mime, dataUrl } = await compressImageForUpload(file);
      const dataBase64 = dataUrl.split(",")[1];
      const { id } = await uploadAssetFn({ data: { mime, dataBase64 } });
      setImageAssetId(id);
      setPreviewUrl(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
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
      <div className="rounded-3xl border border-border bg-card p-6">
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
            <p className="text-xs text-muted-foreground">
              Use <code className="rounded bg-muted px-1">{"{nome}"}</code> pro primeiro nome do destinatário e{" "}
              <code className="rounded bg-muted px-1">{"{aleatorio}"}</code> pra variar cada mensagem (evita que o
              WhatsApp trate como spam por texto idêntico repetido).
            </p>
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
        <div className="rounded-3xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Último disparo</h2>
            <span className="text-xs font-medium text-muted-foreground">{statusLabel(latestBroadcast.status)}</span>
          </div>
          <p className="mt-2 truncate text-sm text-muted-foreground">{latestBroadcast.caption}</p>
          <div className="mt-3 flex items-center gap-4 text-sm">
            <span className="text-foreground">
              {latestBroadcast.sentCount + latestBroadcast.failedCount}/{latestBroadcast.totalTargets} processados
            </span>
            <span className="text-success">{latestBroadcast.sentCount} enviados</span>
            {latestBroadcast.failedCount > 0 && (
              <span className="text-destructive">{latestBroadcast.failedCount} falharam</span>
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

      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 className="text-sm font-semibold text-foreground">Histórico de disparos</h2>
        <div className="mt-4">
          <DataTable
            data={broadcasts ?? []}
            columns={whatsappBroadcastColumns}
            keyExtractor={(row) => row.id}
            isLoading={broadcastsLoading}
            pageSize={10}
          />
        </div>
      </div>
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
    <div className="rounded-3xl border border-border bg-card p-6">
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

const PREVIEW_DEBOUNCE_MS = 500;

function NovoDisparoEmail() {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const previewTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: eligible } = useQuery({
    queryKey: ["broadcast-email-eligible-count"],
    queryFn: () => contarDestinatariosBroadcastEmailFn(),
  });

  const { data: broadcasts, isLoading: broadcastsLoading, refetch: refetchBroadcasts } = useQuery({
    queryKey: ["broadcast-email-list"],
    queryFn: () => listarBroadcastsEmailFn(),
    refetchInterval: (query) => {
      const latest = query.state.data?.[0];
      return latest && latest.status !== "done" && latest.status !== "cancelled" ? BROADCAST_POLL_MS : false;
    },
  });
  const latestBroadcast = broadcasts?.[0];

  const preview = useMutation({
    mutationFn: (html: string) => previewBroadcastEmailFn({ data: { htmlBody: html } }),
    onSuccess: (result) => setPreviewHtml(result.html),
  });

  // Debounce: renderiza o preview (com rodapé de descadastro injetado) só depois
  // que o admin para de digitar por um instante — evita bater no server function a
  // cada tecla.
  useEffect(() => {
    if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current);
    if (!htmlBody.trim()) {
      setPreviewHtml("");
      return;
    }
    previewTimeoutRef.current = setTimeout(() => {
      preview.mutate(htmlBody);
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [htmlBody]);

  const criar = useMutation({
    mutationFn: () => criarBroadcastEmailFn({ data: { subject: subject.trim(), htmlBody: htmlBody.trim() } }),
    onSuccess: () => {
      toast.success("Disparo criado! O envio acontece em lotes ao longo dos próximos minutos.");
      setSubject("");
      setHtmlBody("");
      setPreviewHtml("");
      queryClient.invalidateQueries({ queryKey: ["broadcast-email-list"] });
      refetchBroadcasts();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao criar disparo"),
  });

  const canSend = subject.trim().length > 0 && htmlBody.trim().length > 0 && !criar.isPending;
  const total = eligible?.total ?? 0;

  const handleSend = () => {
    if (!canSend) return;
    if (
      window.confirm(
        `Disparar este email pra ${total} usuário${total === 1 ? "" : "s"} cadastrado${total === 1 ? "" : "s"}? O envio é feito aos poucos, em lotes — não dá pra desfazer.`,
      )
    ) {
      criar.mutate();
    }
  };

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 className="text-sm font-semibold text-foreground">Novo disparo</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Assunto + HTML/CSS customizado, enviados aos poucos (em lotes) pra todo usuário cadastrado. O
          rodapé com o link de descadastro é injetado automaticamente — não precisa colocar no HTML.
        </p>

        <div className="mt-4 space-y-3">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Assunto do email..."
            maxLength={500}
            className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-lp-orange"
          />

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">HTML/CSS</p>
              <textarea
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                placeholder="Cole aqui o HTML/CSS do email..."
                rows={16}
                className="w-full resize-none rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-lp-orange"
              />
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Preview</p>
              <div className="h-[calc(16*1.5rem+1.5rem)] overflow-hidden rounded-lg border border-border bg-white">
                {previewHtml ? (
                  <iframe
                    key={previewHtml.length}
                    title="Preview do email"
                    sandbox=""
                    srcDoc={previewHtml}
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    {htmlBody.trim() ? "Renderizando..." : "Cole um HTML pra ver a prévia"}
                  </div>
                )}
              </div>
            </div>
          </div>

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

      {latestBroadcast && (
        <div className="rounded-3xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Último disparo</h2>
            <span className="text-xs font-medium text-muted-foreground">{statusLabel(latestBroadcast.status)}</span>
          </div>
          <p className="mt-2 truncate text-sm text-muted-foreground">{latestBroadcast.subject}</p>
          <div className="mt-3 flex items-center gap-4 text-sm">
            <span className="text-foreground">
              {latestBroadcast.sentCount + latestBroadcast.failedCount}/{latestBroadcast.totalTargets} processados
            </span>
            <span className="text-success">{latestBroadcast.sentCount} enviados</span>
            {latestBroadcast.failedCount > 0 && (
              <span className="text-destructive">{latestBroadcast.failedCount} falharam</span>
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

      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 className="text-sm font-semibold text-foreground">Histórico de disparos</h2>
        <div className="mt-4">
          <DataTable
            data={broadcasts ?? []}
            columns={emailBroadcastColumns}
            keyExtractor={(row) => row.id}
            isLoading={broadcastsLoading}
            pageSize={10}
          />
        </div>
      </div>
    </div>
  );
}

function EmailBroadcastPanel() {
  return (
    <div>
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lp-orange-light/20 text-lp-orange">
            <Mail className="h-5 w-5" />
          </div>
          <p className="text-sm text-muted-foreground">
            O envio usa o SMTP já configurado da plataforma — não precisa conectar nada aqui, diferente do
            WhatsApp.
          </p>
        </div>
      </div>
      <NovoDisparoEmail />
    </div>
  );
}

function EnvioEmMassa() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Envio em Massa"
        subtitle="Campanhas de WhatsApp e Email para a base de usuários."
      />

      <Tabs defaultValue="whatsapp">
        <TabsList>
          <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
          <TabsTrigger value="email">Email</TabsTrigger>
        </TabsList>
        <TabsContent value="whatsapp">
          <WhatsappBroadcastPanel />
        </TabsContent>
        <TabsContent value="email">
          <EmailBroadcastPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
