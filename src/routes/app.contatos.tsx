import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Users, Plus, MoreVertical, Send, Pencil, Trash2, X } from "lucide-react";
import { initials, avatarTint, type Contato } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { listarContatosFn, criarContatoFn, removerContatoFn } from "@/lib/api/contatos.functions";

export const Route = createFileRoute("/app/contatos")({
  head: () => ({ meta: [{ title: "Contatos — LaranjaPay" }] }),
  component: Contatos,
  loader: () => listarContatosFn(),
});

function Contatos() {
  const initialList = Route.useLoaderData();
  const router = useRouter();
  const [list, setList] = useState<Contato[]>(initialList);
  const [menuId, setMenuId] = useState<string | null>(null);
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
  const openEdit = (c: Contato) => { setEditing(c); setNome(c.nome); setChave(c.chave); setFormOpen(true); setMenuId(null); };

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
      setMenuId(null);
      toast.success("Contato removido.");
      await refresh();
    } catch {
      toast.error("Não foi possível remover o contato.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{list.length} contatos salvos</p>
        <button onClick={openNew} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground">
          <Plus className="h-4 w-4" /> Adicionar contato
        </button>
      </div>

      {list.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border border-border bg-card py-16 text-center">
          <Users className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Você ainda não tem contatos salvos.</p>
          <button onClick={openNew} className="text-sm font-medium text-lp-orange hover:underline">Adicionar contato</button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card">
          {list.map((c, i) => (
            <div key={c.id} className={cn("flex items-center gap-3 px-4 py-3.5", i > 0 && "border-t border-border/70")}>
              <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold", avatarTint(c.nome))}>
                {initials(c.nome)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{c.nome}</p>
                <p className="truncate text-xs text-muted-foreground">{c.tipoChave} · {c.chave}</p>
              </div>
              <Link
                to="/app/enviar"
                aria-label={`Enviar PIX para ${c.nome}`}
                className="grid h-9 w-9 place-items-center rounded-lg text-lp-orange hover:bg-muted"
              >
                <Send className="h-4 w-4" />
              </Link>
              <div className="relative">
                <button onClick={() => setMenuId(menuId === c.id ? null : c.id)} aria-label="Opções" className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
                  <MoreVertical className="h-4 w-4" />
                </button>
                {menuId === c.id && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
                    <div className="absolute right-0 z-50 mt-1 w-36 overflow-hidden rounded-xl border border-border bg-popover shadow-md">
                      <button onClick={() => openEdit(c)} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted">
                        <Pencil className="h-4 w-4" /> Editar
                      </button>
                      <button onClick={() => remove(c.id)} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-muted">
                        <Trash2 className="h-4 w-4" /> Remover
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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
