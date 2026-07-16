import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listarCuponsFn, criarCupomFn, excluirCupomFn } from "@/lib/api/coupon.functions";

/** Aba de cupons do editor pós-criação. Cupons referenciam `paymentLinkId` e só fazem
 *  sentido depois que o link já existe — por isso não faz parte do wizard de criação
 *  (Task 8), só do editor pós-criação (Task 9). Extraído de `LinkEditor.tsx` (versão
 *  pré-planos) sem mudanças de comportamento. */
export function CuponsTab({ linkId }: { linkId?: string }) {
  const qc = useQueryClient();
  const { data: cupons = [] } = useQuery({ queryKey: ["cupons"], queryFn: () => listarCuponsFn() });
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");

  const criar = useMutation({
    mutationFn: () =>
      criarCupomFn({
        data: {
          code,
          discountType: type,
          discountValue:
            type === "percent"
              ? Math.round(parseFloat(value) * 100)
              : Math.round(parseFloat(value.replace(",", ".")) * 100),
          paymentLinkId: linkId ?? null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cupons"] });
      setCode("");
      setValue("");
      toast.success("Cupom criado");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao criar cupom"),
  });
  const excluir = useMutation({
    mutationFn: (id: string) => excluirCupomFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cupons"] }),
  });

  return (
    <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="CÓDIGO"
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "percent")}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        >
          <option value="percent">%</option>
          <option value="fixed">R$</option>
        </select>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          placeholder={type === "percent" ? "10" : "5,00"}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] text-white outline-none transition-colors focus:border-[#ff6a00]/50 px-3 py-2 text-sm"
        />
        <button
          onClick={() => criar.mutate()}
          disabled={!code || !value || criar.isPending}
          className="rounded-xl bg-gradient-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          Adicionar
        </button>
      </div>
      <ul className="space-y-2">
        {cupons.map((c) => (
          <li
            key={c.id}
            className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-white/80"
          >
            <span>
              <b className="text-white">{c.code}</b> —{" "}
              {c.discountType === "percent"
                ? `${c.discountValue / 100}%`
                : `R$ ${(c.discountValue / 100).toFixed(2)}`}{" "}
              {c.redeemedCount > 0 && (
                <span className="text-white/45">· {c.redeemedCount} uso(s)</span>
              )}
            </span>
            <button
              onClick={() => excluir.mutate(c.id)}
              className="text-red-400 hover:underline"
            >
              Excluir
            </button>
          </li>
        ))}
        {cupons.length === 0 && (
          <li className="text-sm text-white/45">Nenhum cupom ainda.</li>
        )}
      </ul>
    </div>
  );
}
