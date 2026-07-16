import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles, ExternalLink, Loader2 } from "lucide-react";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { ModelPicker } from "@/components/funnels/shared/ModelPicker";
import { TelegramPreview } from "@/components/funnels/shared/TelegramPreview";
import { setAiModeEnabledFn, setAiApiKeyFn } from "@/lib/api/funnel.functions";
import { validateOpenRouterKeyFn } from "@/lib/api/openrouter.functions";

export function AiModeTab({
  funnelId,
  config,
  onChange,
  aiModeEnabled,
  aiApiKeyConfigured,
  onRemoteChange,
}: {
  funnelId: string;
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
  aiModeEnabled: boolean;
  aiApiKeyConfigured: boolean;
  onRemoteChange: () => void;
}) {
  const ai = config.aiMode;
  const set = (patch: Partial<typeof ai>) => onChange({ ...config, aiMode: { ...ai, ...patch } });
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [keyStatus, setKeyStatus] = useState<"idle" | "valid" | "invalid">("idle");

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => setAiModeEnabledFn({ data: { funnelId, enabled } }),
    onSuccess: () => { onRemoteChange(); toast.success("Modo IA atualizado"); },
    onError: () => toast.error("Não foi possível atualizar o Modo IA"),
  });

  const saveKey = useMutation({
    mutationFn: async () => {
      const { valid } = await validateOpenRouterKeyFn({ data: { apiKey: apiKeyDraft } });
      if (!valid) { setKeyStatus("invalid"); throw new Error("chave inválida"); }
      return setAiApiKeyFn({ data: { funnelId, apiKey: apiKeyDraft } });
    },
    onSuccess: () => { setKeyStatus("valid"); setApiKeyDraft(""); onRemoteChange(); toast.success("Chave salva"); },
    onError: () => toast.error("Chave da OpenRouter inválida"),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <ToggleCard
          title="Ativar Modo IA"
          description="Troca as respostas de botão fixo por uma conversa natural com IA — planos, order bump, downsell e packs continuam vindo da configuração das outras abas."
          enabled={aiModeEnabled}
          onToggle={(enabled) => toggle.mutate(enabled)}
        >
          <div className="space-y-4">
            <Field label="Nome da IA" htmlFor="">
              <Input value={ai.name} placeholder="Ex.: Bia" onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Personalidade" htmlFor="">
              <RichTextEditor
                value={ai.personality}
                onChange={(personality) => set({ personality })}
              />
              <p className="mt-1 text-xs text-white/40">
                Ex.: "Seja simpática, direta, use poucos emojis, nunca pareça um robô."
              </p>
            </Field>
            <Field label="Chave da OpenRouter" htmlFor="">
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={apiKeyDraft}
                  placeholder={aiApiKeyConfigured ? "•••••••• (configurada)" : "sk-or-v1-..."}
                  onChange={(e) => { setApiKeyDraft(e.target.value); setKeyStatus("idle"); }}
                />
                <button
                  type="button"
                  disabled={!apiKeyDraft || saveKey.isPending}
                  onClick={() => saveKey.mutate()}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-sm text-white/80 disabled:opacity-40"
                >
                  {saveKey.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Salvar"}
                </button>
              </div>
              <a
                href="https://openrouter.ai/keys" target="_blank" rel="noreferrer"
                className="mt-1 flex items-center gap-1 text-xs text-[#ff8a3d] hover:underline"
              >
                Pegar minha chave em openrouter.ai/keys <ExternalLink className="h-3 w-3" />
              </a>
              {keyStatus === "invalid" && <p className="mt-1 text-xs text-red-400">Chave inválida ou sem créditos.</p>}
            </Field>
            <Field label="Modelo de IA" htmlFor="">
              <ModelPicker value={ai.model} onChange={(model) => set({ model })} />
            </Field>
            <ToggleCard
              title="Tentar de novo sozinho"
              description="Se o modelo escolhido falhar, a IA tenta automaticamente outro modelo grátis antes de desistir."
              enabled={ai.autoRetryEnabled}
              onToggle={(autoRetryEnabled) => set({ autoRetryEnabled })}
            >
              <div />
            </ToggleCard>
          </div>
        </ToggleCard>
      </div>
      <div className="lg:sticky lg:top-16 h-fit space-y-2">
        <TelegramPreview text={config.welcome.message} buttons={config.welcome.ctaEnabled ? [{ label: config.welcome.ctaText }] : []} />
        {aiModeEnabled && (
          <p className="flex items-center gap-1.5 text-xs text-white/40">
            <Sparkles className="h-3.5 w-3.5 text-[#ff8a3d]" />
            A partir da 1ª resposta do cliente, quem responde é {ai.name || "a IA"}.
          </p>
        )}
      </div>
    </div>
  );
}
