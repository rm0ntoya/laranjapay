import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  iniciarConexaoWhatsappFn,
  statusConexaoWhatsappFn,
  desconectarWhatsappFn,
} from "@/lib/api/user-whatsapp.functions";
import { Banner } from "@/components/ui-pro/glass";

const STATUS_POLL_MS = 4000;
const QR_REFRESH_MS = 20000;

const PASSOS = [
  { id: "conectar", label: "Conectar" },
  { id: "escanear", label: "Escanear" },
  { id: "conectado", label: "Conectado" },
];

const BENEFICIOS = [
  { icone: Bell, titulo: "Lembretes automáticos", desc: "Cobranças pendentes são lembradas sozinhas por WhatsApp." },
  { icone: MessageCircle, titulo: "Cobrar por WhatsApp", desc: "Envie cobranças PIX direto na conversa com o cliente." },
  { icone: ShieldCheck, titulo: "Conexão criptografada", desc: "Seu número nunca é exposto — só a LaranjaPay envia mensagens." },
];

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

  // Passo atual do stepper derivado do estado REAL da conexão.
  const idx = isConnected ? 2 : connecting ? 1 : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Integração</p>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Meu WhatsApp</h2>
        <p className="mt-1.5 max-w-2xl text-sm text-white/55">
          Conecte seu número pra usar Cobrar por WhatsApp e Lembretes automáticos direto na conversa com seus
          clientes.
        </p>
      </div>

      {/* Banner */}
      <Banner
        src="/images/whatsapp-banner.png"
        alt="Pintura em tons de laranja remetendo a comunicação e conexão"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sempre por perto</p>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
          Seu cliente já está no WhatsApp
        </h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Cobre, lembre e receba sem sair da conversa que ele já usa todo dia.
        </p>
      </Banner>

      {/* Stepper horizontal */}
      <div className="flex items-center justify-center gap-2 sm:gap-4">
        {PASSOS.map((p, i) => (
          <div key={p.id} className="flex items-center gap-2 sm:gap-4">
            <div className="flex flex-col items-center gap-2">
              <span
                className={`grid h-9 w-9 place-items-center rounded-full border-2 text-xs font-semibold transition-colors ${
                  i < idx
                    ? "border-[#ff8a3d] bg-[#ff6a00] text-white"
                    : i === idx
                      ? "border-[#ff8a3d] bg-[#ff6a00]/15 text-[#ff8a3d]"
                      : "border-white/[0.12] bg-white/[0.03] text-white/30"
                }`}
              >
                {i < idx ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </span>
              <span
                className={`font-mono text-[10.5px] uppercase tracking-[0.1em] ${
                  i <= idx ? "text-white/70" : "text-white/30"
                }`}
              >
                {p.label}
              </span>
            </div>
            {i < PASSOS.length - 1 && (
              <span className={`mb-5 h-px w-10 sm:w-20 ${i < idx ? "bg-[#ff8a3d]/60" : "bg-white/[0.08]"}`} />
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Card de pareamento */}
        <section className="flex flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-gradient-to-b from-black/40 to-[#160c05]/60 p-8 text-center backdrop-blur-xl">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-white/40" />
            </div>
          ) : isConnected ? (
            <motion.div
              key="connected"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center"
            >
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <h3 className="mt-5 text-lg font-medium text-white">WhatsApp conectado</h3>
              {status?.phoneDisplay && (
                <p className="mt-1.5 font-mono text-sm text-white/60">{status.phoneDisplay}</p>
              )}
              <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Conectado
              </span>
              <button
                onClick={() => desconectar.mutate()}
                disabled={desconectar.isPending}
                className="mt-6 flex h-11 items-center gap-2 rounded-xl border border-white/[0.1] px-6 text-sm font-medium text-white/70 transition-colors hover:border-red-500/40 hover:text-red-400 disabled:opacity-60"
              >
                {desconectar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Desconectar
              </button>
            </motion.div>
          ) : connecting ? (
            <motion.div
              key="connecting"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center"
            >
              <div className="relative">
                <span className="pointer-events-none absolute inset-0 -m-3 animate-pulse rounded-2xl bg-[#ff6a00]/20 blur-xl" />
                {/* QR REAL — servido pelo backend, atualizado via qrTs */}
                <img
                  src={`/api/user-whatsapp/qr?t=${qrTs}`}
                  alt="QR code de conexão do WhatsApp"
                  className="relative h-44 w-44 rounded-xl border border-border bg-white p-3"
                />
              </div>
              <h3 className="mt-5 flex items-center gap-2 text-sm font-medium text-white">
                <QrCode className="h-4 w-4 text-[#ff8a3d]" /> Aguardando leitura do QR Code
              </h3>
              <ol className="mt-3 space-y-1 text-left text-[12.5px] text-white/50">
                <li>1. Abra o WhatsApp no seu celular</li>
                <li>2. Toque em Configurações → Aparelhos conectados</li>
                <li>3. Toque em Conectar aparelho e aponte pro QR acima</li>
              </ol>
              <span className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] text-white/35">
                <Clock className="h-3 w-3 animate-pulse" /> Atualizando automaticamente...
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="disconnected"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center"
            >
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_30px_-5px_rgba(255,106,0,0.6)]">
                <MessageCircle className="h-7 w-7" />
              </span>
              <h3 className="mt-5 text-lg font-medium text-white">Nenhum WhatsApp conectado</h3>
              <p className="mt-1.5 max-w-xs text-[13.5px] text-white/50">
                Conecte seu número pra ativar cobranças e lembretes automáticos por WhatsApp.
              </p>
              <button
                onClick={() => iniciar.mutate()}
                disabled={iniciar.isPending}
                className="mt-6 flex h-11 items-center gap-2 rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {iniciar.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Smartphone className="h-4 w-4" />
                )}
                Conectar meu WhatsApp
              </button>
            </motion.div>
          )}
        </section>

        {/* Sidebar benefícios */}
        <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <h3 className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Pra que serve</h3>
          <div className="space-y-4">
            {BENEFICIOS.map((b) => (
              <div
                key={b.titulo}
                className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#ff6a00]/10 text-[#ff8a3d]">
                  <b.icone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-white/85">{b.titulo}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">{b.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/app/config/whatsapp")({
  component: WhatsappPage,
});
