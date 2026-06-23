import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  listarAfiliadosAdminFn,
  listarTransacoesDemoAdminFn,
  setSaldoDemoAdminFn,
  setAcessoDemoAdminFn,
  gerarEntradaDemoAdminFn,
  gerarSaidaDemoAdminFn,
  buscarUsuariosParaAfiliadoFn,
  criarAfiliadoAdminFn,
} from "@/lib/api/admin-affiliates.functions";

export const Route = createFileRoute("/admin/afiliados/contas")({
  head: () => ({ meta: [{ title: "Admin — Contas demo de afiliados" }] }),
  component: AdminContasDemo,
});

const brl = (c: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);

function AdminContasDemo() {
  const qc = useQueryClient();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [novoSaldo, setNovoSaldo] = useState("");
  const [busca, setBusca] = useState("");
  const [buscaAtiva, setBuscaAtiva] = useState("");

  const { data: afiliados = [] } = useQuery({ queryKey: ["admin-afiliados"], queryFn: () => listarAfiliadosAdminFn() });
  const { data: usuariosEncontrados = [], isFetching: buscando } = useQuery({
    queryKey: ["admin-buscar-usuario-afiliado", buscaAtiva],
    queryFn: () => buscarUsuariosParaAfiliadoFn({ data: { q: buscaAtiva } }),
    enabled: buscaAtiva.length > 0,
  });

  const criar = useMutation({
    mutationFn: (userId: string) => criarAfiliadoAdminFn({ data: { userId } }),
    onSuccess: (r) => {
      toast.success(r.jaExistia ? `Usuário já era afiliado (código ${r.code})` : `Afiliado criado · código ${r.code}`);
      setBusca("");
      setBuscaAtiva("");
      setSelecionado(r.id);
      qc.invalidateQueries({ queryKey: ["admin-afiliados"] });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar afiliado"),
  });
  const { data: transacoes = [] } = useQuery({
    queryKey: ["admin-demo-transacoes", selecionado],
    queryFn: () => listarTransacoesDemoAdminFn({ data: { affiliateId: selecionado! } }),
    enabled: !!selecionado,
  });

  const inval = () => {
    qc.invalidateQueries({ queryKey: ["admin-afiliados"] });
    qc.invalidateQueries({ queryKey: ["admin-demo-transacoes", selecionado] });
  };

  const setSaldo = useMutation({
    mutationFn: () => setSaldoDemoAdminFn({ data: { affiliateId: selecionado!, amountCents: Math.round(Number(novoSaldo.replace(",", ".")) * 100) } }),
    onSuccess: () => { toast.success("Saldo demo atualizado"); setNovoSaldo(""); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao atualizar saldo"),
  });

  const setAcesso = useMutation({
    mutationFn: (enabled: boolean) => setAcessoDemoAdminFn({ data: { affiliateId: selecionado!, enabled } }),
    onSuccess: () => { toast.success("Acesso atualizado"); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao atualizar acesso"),
  });

  const entrada = useMutation({
    mutationFn: () => gerarEntradaDemoAdminFn({ data: { affiliateId: selecionado! } }),
    onSuccess: () => { toast.success("Entrada gerada"); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao gerar entrada"),
  });

  const saida = useMutation({
    mutationFn: () => gerarSaidaDemoAdminFn({ data: { affiliateId: selecionado! } }),
    onSuccess: () => { toast.success("Saída gerada"); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao gerar saída"),
  });

  const afiliado = afiliados.find((a) => a.id === selecionado);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Contas demo de afiliados</h1>
        <Link to="/admin/afiliados" className="text-sm font-medium text-lp-orange hover:underline">← Saques</Link>
      </div>
      <p className="text-sm text-muted-foreground">Saldo e extrato cosméticos, separados do ledger real — uso exclusivo para material de divulgação dos afiliados.</p>

      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Criar afiliado</p>
        <p className="mt-1 text-xs text-muted-foreground">Busque um usuário existente (email, username ou nome) e crie o registro de afiliado pra ele.</p>
        <div className="mt-3 flex gap-2">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") setBuscaAtiva(busca.trim()); }}
            placeholder="Buscar usuário..."
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            onClick={() => setBuscaAtiva(busca.trim())}
            disabled={!busca.trim()}
            className="rounded-xl border border-border px-3 py-2 text-sm"
          >
            Buscar
          </button>
        </div>
        {buscaAtiva && (
          <div className="mt-3 overflow-hidden rounded-xl border border-border">
            {buscando ? (
              <p className="p-3 text-sm text-muted-foreground">Buscando...</p>
            ) : usuariosEncontrados.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">Nenhum usuário encontrado.</p>
            ) : (
              <ul>
                {usuariosEncontrados.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 border-b border-border/50 p-3 last:border-0">
                    <div>
                      <p className="text-sm font-medium text-foreground">{u.fullName ?? u.username ?? u.email}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                    {u.jaEhAfiliado ? (
                      <span className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs text-emerald-600">
                        Já é afiliado
                      </span>
                    ) : (
                      <button
                        onClick={() => criar.mutate(u.id)}
                        disabled={criar.isPending}
                        className="rounded-lg border border-lp-orange px-3 py-1.5 text-xs text-lp-orange disabled:opacity-50"
                      >
                        {criar.isPending ? "Criando..." : "Tornar afiliado"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr><th className="p-3">Afiliado</th><th className="p-3">Demo</th></tr>
            </thead>
            <tbody>
              {afiliados.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => setSelecionado(a.id)}
                  className={`cursor-pointer border-b border-border/50 hover:bg-muted/40 ${selecionado === a.id ? "bg-muted/60" : ""}`}
                >
                  <td className="p-3">
                    <p className="font-medium text-foreground">{a.code}</p>
                    <p className="text-xs text-muted-foreground">{a.userEmail}</p>
                  </td>
                  <td className="p-3">
                    <span className={a.canWithdrawDemoBalance ? "text-emerald-600" : "text-muted-foreground"}>
                      {a.canWithdrawDemoBalance ? "Ativo" : "Desativado"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {afiliados.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nenhum afiliado.</p>}
        </div>

        <div className="space-y-4">
          {!afiliado ? (
            <div className="grid place-items-center rounded-2xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
              Selecione um afiliado.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-foreground">{afiliado.code} · {afiliado.userEmail}</p>
                    <p className="text-sm text-muted-foreground">Saldo demo atual: <span className="font-medium text-foreground">{brl(afiliado.demoBalanceCents)}</span></p>
                  </div>
                  <button
                    onClick={() => setAcesso.mutate(!afiliado.canWithdrawDemoBalance)}
                    disabled={setAcesso.isPending}
                    className={`rounded-xl border px-3 py-1.5 text-sm ${afiliado.canWithdrawDemoBalance ? "border-destructive text-destructive" : "border-emerald-600 text-emerald-600"}`}
                  >
                    {afiliado.canWithdrawDemoBalance ? "Desativar acesso demo" : "Ativar acesso demo"}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground">Definir saldo demo (R$)</label>
                    <input
                      value={novoSaldo}
                      onChange={(e) => setNovoSaldo(e.target.value)}
                      placeholder="0,00"
                      className="block rounded-xl border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    onClick={() => setSaldo.mutate()}
                    disabled={setSaldo.isPending || !novoSaldo.trim()}
                    className="rounded-xl border border-lp-orange px-3 py-2 text-sm text-lp-orange"
                  >
                    Aplicar
                  </button>
                  <button onClick={() => entrada.mutate()} disabled={entrada.isPending} className="rounded-xl border border-emerald-600 px-3 py-2 text-sm text-emerald-600">
                    + Gerar entrada
                  </button>
                  <button onClick={() => saida.mutate()} disabled={saida.isPending} className="rounded-xl border border-destructive px-3 py-2 text-sm text-destructive">
                    − Gerar saída
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Tipo</th><th className="p-3 text-right">Valor</th></tr>
                  </thead>
                  <tbody>
                    {transacoes.map((t) => (
                      <tr key={t.id} className="border-b border-border/50">
                        <td className="p-3 text-muted-foreground">{new Date(t.createdAt).toLocaleString("pt-BR")}</td>
                        <td className="p-3">{t.description}</td>
                        <td className="p-3">
                          <span className={t.type === "entrada" ? "text-emerald-600" : "text-destructive"}>{t.type === "entrada" ? "Entrada" : "Saída"}</span>
                        </td>
                        <td className="p-3 text-right font-medium">{t.type === "saida" ? "-" : "+"}{brl(t.amountCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {transacoes.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nenhum lançamento demo.</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
