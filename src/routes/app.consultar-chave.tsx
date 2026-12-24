import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Search, Loader2, BadgeCheck, ShieldAlert, Clock, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { detectPixKeyType, isAmbiguousPixKey, pixKeyTypeLabel } from "@/domain/pix";
import { consultarChavePixFn, type ConsultarChavePixResult } from "@/lib/api/dict-lookup.functions";

export const Route = createFileRoute("/app/consultar-chave")({
  head: () => ({ meta: [{ title: "Consultar Chave PIX — LaranjaPay" }] }),
  component: ConsultarChave,
});

function friendlyErrorMessage(err: unknown, fallback: string): string {
  const msg = (err as { message?: string })?.message;
  if (!msg || msg.trim().startsWith("[")) return fallback;
  return msg;
}

function ConsultarChave() {
  const [key, setKey] = useState("");
  const [preferred, setPreferred] = useState<"PHONE" | "CPF" | undefined>(undefined);
  const [result, setResult] = useState<ConsultarChavePixResult | null>(null);

  const ambiguous = isAmbiguousPixKey(key);
  const detectedType = key.trim() ? pixKeyTypeLabel(detectPixKeyType(key)) : null;

  const mutation = useMutation({
    mutationFn: () => consultarChavePixFn({ data: { key: key.trim(), preferred: ambiguous ? preferred : undefined } }),
    onSuccess: (r) => setResult(r),
    onError: () => setResult(null),
  });

  const canSubmit = key.trim().length >= 3 && !(ambiguous && !preferred) && !mutation.isPending;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Consultar chave PIX"
        subtitle="Veja o nome e o banco de quem é dona de uma chave antes de transferir — direto do DICT do Banco Central."
      />

      <GlassCard className="mt-6">
        <SectionLabel>Chave a consultar</SectionLabel>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <Input
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setResult(null);
              setPreferred(undefined);
            }}
            placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
            className="flex-1"
          />
          <Button
            variant="brand"
            disabled={!canSubmit}
            onClick={() => mutation.mutate()}
            className="shrink-0"
          >
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Search />}
            Consultar
          </Button>
        </div>

        {detectedType && !ambiguous && (
          <p className="mt-2 text-xs text-white/40">Detectado como: {detectedType}</p>
        )}

        {ambiguous && (
          <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-3">
            <p className="text-xs text-amber-200/80">
              11 dígitos: pode ser celular ou CPF. Qual é?
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={preferred === "PHONE" ? "brand" : "outline"}
                onClick={() => setPreferred("PHONE")}
              >
                Telefone
              </Button>
              <Button
                type="button"
                size="sm"
                variant={preferred === "CPF" ? "brand" : "outline"}
                onClick={() => setPreferred("CPF")}
              >
                CPF
              </Button>
            </div>
          </div>
        )}

        {mutation.isError && (
          <p className="mt-3 text-sm text-destructive">
            {friendlyErrorMessage(mutation.error, "Não foi possível consultar agora. Tenta de novo em instantes.")}
          </p>
        )}

        {result && <ResultCard result={result} />}
      </GlassCard>

      <p className="mt-4 text-center text-xs text-white/30">
        Consulta ao DICT (Banco Central) via nosso provedor de pagamentos. Documento do
        titular sempre mascarado — nunca mostramos o CPF/CNPJ completo de terceiros.
      </p>
    </div>
  );
}

function ResultCard({ result }: { result: ConsultarChavePixResult }) {
  if (result.status === "found") {
    return (
      <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-4">
        <div className="flex items-center gap-2 text-emerald-300">
          <BadgeCheck className="h-5 w-5" />
          <span className="text-sm font-semibold">Chave encontrada</span>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label="Nome" value={result.ownerName} />
          <Row label="Documento" value={result.ownerDocumentMasked} mono />
          <Row label="Banco" value={result.bankName} />
          <Row label="Tipo de chave" value={result.keyType} />
        </dl>
        <p className="mt-3 text-xs text-white/35">
          {result.remainingToday} consulta{result.remainingToday === 1 ? "" : "s"} restante
          {result.remainingToday === 1 ? "" : "s"} hoje.
        </p>
      </div>
    );
  }

  if (result.status === "not_found") {
    return (
      <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex items-center gap-2 text-white/60">
          <KeyRound className="h-5 w-5" />
          <span className="text-sm font-semibold">Chave não encontrada</span>
        </div>
        <p className="mt-1 text-sm text-white/40">
          Essa chave não está registrada no DICT. Confere se digitou certo.
        </p>
      </div>
    );
  }

  if (result.status === "quota_exceeded") {
    return (
      <StatusRow icon={Clock} tone="amber" title="Limite diário atingido"
        detail="Você já fez 30 consultas hoje. Volta amanhã." />
    );
  }

  if (result.status === "rate_limited") {
    return (
      <StatusRow icon={Clock} tone="amber" title="Muita gente consultando agora"
        detail="Espera um minutinho e tenta de novo." />
    );
  }

  return (
    <StatusRow icon={ShieldAlert} tone="red" title="Consulta indisponível"
      detail="O sistema do Banco Central está fora do ar no momento. Tenta mais tarde." />
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-white/40">{label}</dt>
      <dd className={mono ? "font-mono text-white/85" : "font-medium text-white/85"}>{value}</dd>
    </div>
  );
}

function StatusRow({ icon: Icon, tone, title, detail }: {
  icon: typeof Clock; tone: "amber" | "red"; title: string; detail: string;
}) {
  const toneClass = tone === "amber" ? "border-amber-400/25 bg-amber-400/[0.06] text-amber-300" : "border-destructive/25 bg-destructive/[0.06] text-destructive";
  return (
    <div className={`mt-4 rounded-2xl border p-4 ${toneClass}`}>
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5" />
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <p className="mt-1 text-sm opacity-80">{detail}</p>
    </div>
  );
}
