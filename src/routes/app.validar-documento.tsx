import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCircle2, XCircle, BadgeCheck } from "lucide-react";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Input } from "@/components/ui/input";
import { formatDocumentProgressive, validateDocument } from "@/domain/document-validation";

export const Route = createFileRoute("/app/validar-documento")({
  head: () => ({ meta: [{ title: "Validar CPF/CNPJ — LaranjaPay" }] }),
  component: ValidarDocumento,
});

function ValidarDocumento() {
  const [raw, setRaw] = useState("");

  const formatted = useMemo(() => formatDocumentProgressive(raw), [raw]);
  const result = useMemo(() => validateDocument(raw), [raw]);
  const digits = raw.replace(/\D/g, "");

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Validar CPF/CNPJ"
        subtitle="Confere o dígito verificador antes de cadastrar — evita erro de digitação no formulário."
      />

      <GlassCard className="mt-6">
        <SectionLabel>Documento</SectionLabel>
        <Input
          value={formatted}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="000.000.000-00 ou 00.000.000/0000-00"
          className="mt-2 font-mono text-lg tracking-wide"
          inputMode="numeric"
        />

        {digits.length > 0 && (
          <div
            className={`mt-4 flex items-center gap-3 rounded-2xl border p-4 ${
              result.valid
                ? "border-emerald-400/25 bg-emerald-400/[0.06]"
                : result.kind === "invalid_length"
                  ? "border-white/[0.08] bg-white/[0.02]"
                  : "border-destructive/25 bg-destructive/[0.06]"
            }`}
          >
            {result.valid ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" />
            ) : result.kind === "invalid_length" ? (
              <BadgeCheck className="h-6 w-6 shrink-0 text-white/30" />
            ) : (
              <XCircle className="h-6 w-6 shrink-0 text-destructive" />
            )}
            <div>
              <p className={`text-sm font-semibold ${result.valid ? "text-emerald-300" : result.kind === "invalid_length" ? "text-white/50" : "text-destructive"}`}>
                {result.kind === "invalid_length"
                  ? `Faltam dígitos (${digits.length}/11 ou 14)`
                  : result.valid
                    ? `${result.kind === "cpf" ? "CPF" : "CNPJ"} válido`
                    : `${result.kind === "cpf" ? "CPF" : "CNPJ"} inválido — dígito verificador não bate`}
              </p>
              <p className="mt-0.5 text-xs text-white/35">
                {result.kind === "invalid_length"
                  ? "CPF tem 11 dígitos, CNPJ tem 14."
                  : result.valid
                    ? "Pode usar com segurança em cadastros e checkouts."
                    : "Confere se não trocou nenhum número — documentos com dígito errado nunca foram emitidos."}
              </p>
            </div>
          </div>
        )}
      </GlassCard>

      <p className="mt-4 text-center text-xs text-white/30">
        Só confirma o cálculo do dígito verificador — não confirma que o documento existe
        ou está ativo na Receita Federal.
      </p>
    </div>
  );
}
