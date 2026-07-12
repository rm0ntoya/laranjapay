import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Users, Plus, MoreVertical, Send, Pencil, Trash2, X, RefreshCcw } from "lucide-react";
import { initials, avatarTint, type Contato } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { listarContatosFn, criarContatoFn, removerContatoFn } from "@/lib/api/contatos.functions";
import { useTransfer } from "@/components/app/TransferModals";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";
import { SkeletonBlock, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/app/contatos")({
  head: () => ({ meta: [{ title: "Contatos — LaranjaPay" }] }),
  component: Contatos,
  loader: () => listarContatosFn(),
  pendingComponent: ContatosSkeleton,
  errorComponent: ContatosError,
});

function Contatos() {
  const initialList = Route.useLoaderData();
  const router = useRouter();
  const { openSend } = useTransfer();
  const [list, setList] = useState<Contato[]>(initialList);
  const [editing, setEditing] = useState<Contato | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [chave, setChave] = useState("");

  useEffect(() => { setList(initialList); }, [initialList]);

  const refresh = async () => {
    const data = await listarContatosFn();
    setList(data);
    router.invalidate();
  };

  const openNew = () => { setEditing(null); setNome(""); setChave(""); setFormOpen(true); };
  const openEdit = (c: Contato) => { setEditing(c); setNome(c.nome); setChave(c.chave); setFormOpen(true); };

  const save = async () => {
    if (!nome || !chave) return;
    try {
      if (editing) {
        await criarContatoFn({ data: { nome, chave, tipoChave: editing.tipoChave } });
        toast.success("Contato atualizado.");
      } else {
        await criarContatoFn({ data: { nome, chave, tipoChave: "Aleatória" } });
        toast.success("Contato adicionado.");
      }
      await refresh();
      setFormOpen(false);
    } catch {
      toast.error("Não foi possível salvar o contato.");
    }
  };

  const remove = async (id: string) => {
    try {
      await removerContatoFn({ data: { id } });
      toast.success("Contato removido.");
      await refresh();
    } catch {
      toast.error("Não foi possível remover o contato.");
    }
  };

  const columns: DataTableColumn<Contato>[] = [
    {
      id: "nome",
      header: "Contato",
      sortValue: (c) => c.nome,
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold",
              avatarTint(c.nome),
            )}
          >
            {initials(c.nome)}
          </span>
          <span className="truncate font-semibold text-foreground">{c.nome}</span>
        </div>
      ),
    },
    {
      id: "chave",
      header: "Chave PIX",
      mobileLabel: "Chave PIX",
      sortValue: (c) => c.tipoChave,
      cell: (c) => (
        <span className="text-sm text-muted-foreground">
          {c.tipoChave} · {c.chave}
        </span>
      ),
    },
    {
      id: "acoes",
      header: "",
      align: "right",
      mobileLabel: "Ações",
      cell: (c) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Ações para ${c.nome}`}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={openSend} className="cursor-pointer gap-2">
              <Send className="h-4 w-4 text-lp-orange" /> Enviar PIX
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openEdit(c)} className="cursor-pointer gap-2">
              <Pencil className="h-4 w-4" /> Editar
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => remove(c.id)}
              className="cursor-pointer gap-2 text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" /> Remover
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Contatos"
        subtitle={`${list.length} ${list.length === 1 ? "contato salvo" : "contatos salvos"}`}
        actions={
          <button
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Adicionar contato
          </button>
        }
      />

      <DataTable
        data={list}
        columns={columns}
        keyExtractor={(c) => c.id}
        pageSize={10}
        mobileTitle={(c) => c.nome}
        emptyState={
          <EmptyState
            variant="default"
            title="Você ainda não tem contatos salvos"
            description="Adicione contatos para enviar PIX mais rápido da próxima vez."
            action={
              <button onClick={openNew} className="text-sm font-medium text-lp-orange hover:underline">
                Adicionar contato
              </button>
            }
          />
        }
      />

      {formOpen && (
        <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setFormOpen(false)} />
          <div className="relative w-full max-w-md rounded-t-3xl border border-border bg-card p-6 shadow-elevated sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-foreground">{editing ? "Editar contato" : "Adicionar contato"}</h3>
              <button onClick={() => setFormOpen(false)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Nome</label>
            <input value={nome} onChange={(e) => setNome(e.target.value)} className="mb-4 h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" />
            <label className="mb-1.5 block text-sm font-medium text-foreground">Chave PIX</label>
            <input value={chave} onChange={(e) => setChave(e.target.value)} className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" />
            <p className="mt-1 text-xs text-muted-foreground">CPF, CNPJ, e-mail, telefone ou chave aleatória.</p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setFormOpen(false)} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">Cancelar</button>
              <button onClick={save} className="h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ContatosSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <SkeletonBlock variant="line" width={120} height="1.75rem" />
          <SkeletonBlock variant="line" width={160} height="0.875rem" />
        </div>
        <SkeletonBlock variant="rect" width={170} height={40} className="rounded-xl" />
      </div>
      <SkeletonTableRows rows={5} columns={3} />
    </div>
  );
}

function ContatosError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar seus contatos.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
