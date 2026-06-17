import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, ChevronDown, Headset, CheckCircle2, Clock } from "lucide-react";
import { faqs } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarTicketFn, listarTicketsFn } from "@/lib/api/suporte.functions";

export const Route = createFileRoute("/app/ajuda")({
  head: () => ({ meta: [{ title: "Ajuda — LaranjaPay" }] }),
  component: Ajuda,
});

const statusLabel: Record<string, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  resolvido: "Resolvido",
};

const statusStyle: Record<string, string> = {
  Aberto: "bg-warning/20 text-warning-foreground",
  "Em andamento": "bg-lp-orange/15 text-lp-orange-deep",
  Resolvido: "bg-success/15 text-success",
};

function Ajuda() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const [formOpen, setFormOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [assunto, setAssunto] = useState("");
  const [descricao, setDescricao] = useState("");

  const queryClient = useQueryClient();

  const ticketsQuery = useQuery({
    queryKey: ["suporte", "tickets"],
    queryFn: () => listarTicketsFn(),
  });

  const criarTicketMutation = useMutation({
    mutationFn: (input: { assunto: string; descricao: string }) => criarTicketFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suporte", "tickets"] });
      setFormOpen(false);
      setSent(true);
      setAssunto("");
      setDescricao("");
      toast.success("Chamado enviado!");
    },
    onError: () => {
      toast.error("Não foi possível enviar o chamado. Tente novamente.");
    },
  });

  const tickets = ticketsQuery.data ?? [];

  const filtered = useMemo(
    () => faqs.filter((f) => (f.pergunta + f.resposta).toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  const categorias = Array.from(new Set(filtered.map((f) => f.categoria)));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar nas perguntas frequentes"
          className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
        />
      </div>

      {/* Tickets */}
      {tickets.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-foreground">Seus chamados</h2>
          <div className="rounded-2xl border border-border bg-card">
            {tickets.map((t, i) => {
              const status = statusLabel[t.status] ?? t.status;
              return (
                <div key={t.id} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-border/70")}>
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                    {status === "Resolvido" ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Clock className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{t.assunto}</p>
                    <p className="text-xs text-muted-foreground">{t.descricao}</p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", statusStyle[status])}>{status}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FAQ */}
      <div className="space-y-4">
        {categorias.map((cat) => (
          <div key={cat}>
            <h2 className="mb-2 text-sm font-semibold text-foreground">{cat}</h2>
            <div className="rounded-2xl border border-border bg-card">
              {filtered.filter((f) => f.categoria === cat).map((f) => {
                const idx = faqs.indexOf(f);
                const isOpen = open === idx;
                return (
                  <div key={f.pergunta} className="border-b border-border/70 last:border-0">
                    <button
                      onClick={() => setOpen(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                    >
                      <span className="text-sm font-medium text-foreground">{f.pergunta}</span>
                      <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                    </button>
                    {isOpen && <p className="px-4 pb-4 text-sm text-muted-foreground">{f.resposta}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum resultado para "{query}".</p>
        )}
      </div>

      {/* Contact support */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-brand text-primary-foreground"><Headset className="h-5 w-5" /></span>
          <div>
            <h3 className="text-base font-semibold text-foreground">Não encontrou o que precisava?</h3>
            <p className="mt-1 text-sm text-muted-foreground">Abra um chamado e nossa equipe responde por e-mail.</p>
          </div>
        </div>
        {!formOpen && !sent && (
          <button onClick={() => setFormOpen(true)} className="mt-4 h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
            Abrir chamado
          </button>
        )}
        {sent && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-success/10 p-3 text-sm font-medium text-success">
            <CheckCircle2 className="h-4 w-4" /> Chamado enviado! Responderemos em breve por e-mail.
          </div>
        )}
        {formOpen && !sent && (
          <div className="mt-4 space-y-3">
            <input
              value={assunto}
              onChange={(e) => setAssunto(e.target.value)}
              placeholder="Assunto"
              className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descrição"
              rows={4}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            <div className="flex gap-2">
              <button onClick={() => setFormOpen(false)} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">Cancelar</button>
              <button
                onClick={() => criarTicketMutation.mutate({ assunto, descricao })}
                disabled={!assunto.trim() || !descricao.trim() || criarTicketMutation.isPending}
                className="h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {criarTicketMutation.isPending ? "Enviando..." : "Enviar"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
