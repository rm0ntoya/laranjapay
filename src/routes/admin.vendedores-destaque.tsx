// src/routes/admin.vendedores-destaque.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import {
  listarVendedoresDestaqueAdminFn,
  criarVendedorDestaqueAdminFn,
  removerVendedorDestaqueAdminFn,
} from "@/lib/api/admin-vendedores-destaque.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";

export const Route = createFileRoute("/admin/vendedores-destaque")({
  head: () => ({ meta: [{ title: "Admin — Vendedores em Destaque" }] }),
  component: AdminVendedoresDestaque,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function AdminVendedoresDestaque() {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [username, setUsername] = useState("");
  const [valor, setValor] = useState("");
  const [media, setMedia] = useState("");
  const [avatarAssetId, setAvatarAssetId] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);

  const { data: vendedores = [], isLoading } = useQuery({
    queryKey: ["admin-vendedores-destaque"],
    queryFn: () => listarVendedoresDestaqueAdminFn(),
  });

  const invalidar = () => qc.invalidateQueries({ queryKey: ["admin-vendedores-destaque"] });

  const criar = useMutation({
    mutationFn: () =>
      criarVendedorDestaqueAdminFn({
        data: {
          nomeExibicao: nome,
          usernameExibicao: username,
          avatarAssetId,
          valorBaseCents: Math.round(Number(valor.replace(",", ".")) * 100),
          mediaDiariaCents: media ? Math.round(Number(media.replace(",", ".")) * 100) : undefined,
        },
      }),
    onSuccess: () => {
      toast.success("Vendedor adicionado ao ranking");
      setNome(""); setUsername(""); setValor(""); setMedia(""); setAvatarAssetId(undefined);
      invalidar();
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao adicionar vendedor"),
  });

  const remover = useMutation({
    mutationFn: (id: string) => removerVendedorDestaqueAdminFn({ data: { id } }),
    onSuccess: () => { toast.success("Vendedor removido"); invalidar(); },
  });

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataBase64 = (ev.target?.result as string).split(",")[1];
        const { id } = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
        setAvatarAssetId(id);
      };
      reader.readAsDataURL(file);
    } finally {
      setUploading(false);
    }
  };

  const rankedVendedores = vendedores.map((v, i) => ({ ...v, rank: i + 1 }));

  const columns: DataTableColumn<(typeof rankedVendedores)[number]>[] = useMemo(() => [
    {
      id: "rank",
      header: "#",
      cell: (v) => <span className="text-sm font-bold text-muted-foreground">{v.rank}º</span>,
      align: "center",
    },
    {
      id: "nome",
      header: "Vendedor",
      cell: (v) => (
        <div className="flex items-center gap-3">
          {v.avatarAssetId ? (
            <img src={`/api/link-asset/${v.avatarAssetId}`} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-primary-foreground">
              {v.nomeExibicao[0]?.toUpperCase()}
            </span>
          )}
          <span className="truncate text-sm font-semibold text-foreground">{v.nomeExibicao}</span>
        </div>
      ),
    },
    {
      id: "username",
      header: "Username",
      cell: (v) => <span className="text-sm text-muted-foreground">{v.usernameExibicao}</span>,
    },
    {
      id: "valor",
      header: "Valor",
      cell: (v) => brl(v.valorAtualCents),
      monetary: true,
    },
    {
      id: "acao",
      header: "Ação",
      cell: (v) => (
        <button
          onClick={() => remover.mutate(v.id)}
          aria-label="Remover"
          className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ),
      align: "right",
      hideOnMobile: false,
    },
  ], [remover]);

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Vendedores em Destaque"
        subtitle="Vitrine de vendedores exibida na home pública. Máximo de 5 vendedores. Se configurar uma média diária, o valor total sobe sozinho a cada dia que passa desde a última edição."
      />

      {vendedores.length < 5 && (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
          <div className="grid grid-cols-2 gap-3">
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome de exibição"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@usuario"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="Valor total faturado (R$)"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={media} onChange={(e) => setMedia(e.target.value)} inputMode="decimal" placeholder="Média diária (R$, opcional)"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
          </div>
          <div className="flex items-center gap-3">
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} disabled={uploading} className="text-sm" />
            {avatarAssetId && <img src={`/api/link-asset/${avatarAssetId}`} alt="" className="h-9 w-9 rounded-full object-cover" />}
          </div>
          <button
            type="button"
            disabled={!nome || !username || !valor || criar.isPending}
            onClick={() => criar.mutate()}
            className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {criar.isPending ? "Adicionando…" : "Adicionar ao ranking"}
          </button>
        </div>
      )}

      <DataTable
        data={rankedVendedores}
        columns={columns}
        keyExtractor={(v) => v.id}
        isLoading={isLoading}
        pageSize={0}
        mobileTitle={(v) => `${v.rank}º ${v.nomeExibicao}`}
        emptyState={<p className="py-6 text-center text-sm text-muted-foreground">Nenhum vendedor cadastrado ainda.</p>}
      />
    </div>
  );
}
