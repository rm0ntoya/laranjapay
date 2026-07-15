import type { FunnelConfig, SubscriptionConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

const REMINDER_DAY_OPTIONS = [14, 7, 5, 3, 2, 1, 0];

export function SubscriptionTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const sub = config.subscription;
  const set = (patch: Partial<SubscriptionConfig>) =>
    onChange({ ...config, subscription: { ...sub, ...patch } });

  const toggleReminderDay = (day: number) => {
    const exists = sub.reminderDays.includes(day);
    const reminderDays = exists
      ? sub.reminderDays.filter((d) => d !== day)
      : [...sub.reminderDays, day].sort((x, y) => y - x);
    set({ reminderDays });
  };

  const setExpirationTime = (i: number, value: string) =>
    set({ expirationDayTimes: sub.expirationDayTimes.map((t, j) => (j === i ? value : t)) });
  const removeExpirationTime = (i: number) =>
    set({ expirationDayTimes: sub.expirationDayTimes.filter((_, j) => j !== i) });
  const addExpirationTime = () => set({ expirationDayTimes: [...sub.expirationDayTimes, "09:00"] });

  return (
    <div className="space-y-4">
      <ToggleCard
        title="Entrega específica de renovação"
        description="Usar uma entrega diferente da entrega padrão do plano ao renovar."
        enabled={sub.renewalSpecificDeliveryEnabled}
        onToggle={(renewalSpecificDeliveryEnabled) => set({ renewalSpecificDeliveryEnabled })}
      >
        <DeliverySelector
          value={sub.renewalDelivery ?? { type: "message", message: "" }}
          onChange={(renewalDelivery) => set({ renewalDelivery })}
        />
      </ToggleCard>

      <ToggleCard
        title="Lembretes antes do vencimento"
        description="Envia mensagens automáticas nos dias selecionados antes de expirar."
        enabled={sub.remindersBeforeExpirationEnabled}
        onToggle={(remindersBeforeExpirationEnabled) => set({ remindersBeforeExpirationEnabled })}
      >
        <Field label="Dias antes do vencimento" htmlFor="">
          <div className="flex flex-wrap gap-3">
            {REMINDER_DAY_OPTIONS.map((day) => (
              <label key={day} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={sub.reminderDays.includes(day)}
                  onCheckedChange={() => toggleReminderDay(day)}
                />
                {day === 0 ? "No dia" : `${day} dia${day > 1 ? "s" : ""}`}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Mensagem do lembrete" htmlFor="">
          <RichTextEditor
            value={sub.reminderMessage}
            onChange={(reminderMessage) => set({ reminderMessage })}
          />
        </Field>
      </ToggleCard>

      <ToggleCard
        title="Notificações no dia do vencimento"
        description="Envia mensagens em horários específicos no dia da expiração."
        enabled={sub.expirationDayNotificationsEnabled}
        onToggle={(expirationDayNotificationsEnabled) => set({ expirationDayNotificationsEnabled })}
      >
        <Field label="Horários (HH:MM)" htmlFor="">
          <div className="space-y-2">
            {sub.expirationDayTimes.map((time, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  type="time"
                  value={time}
                  onChange={(e) => setExpirationTime(i, e.target.value)}
                />
                <Button variant="ghost" size="sm" onClick={() => removeExpirationTime(i)}>
                  Remover
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addExpirationTime}>
              + Horário
            </Button>
          </div>
        </Field>
      </ToggleCard>

      <ToggleCard
        title="Mensagem de expiração"
        description="Mensagem enviada quando a assinatura expira."
        enabled={sub.expirationMessageEnabled}
        onToggle={(expirationMessageEnabled) => set({ expirationMessageEnabled })}
      >
        <RichTextEditor
          value={sub.expirationMessage}
          onChange={(expirationMessage) => set({ expirationMessage })}
        />
      </ToggleCard>

      <ToggleCard
        title="Desconto de renovação"
        description="Percentual de desconto oferecido na renovação."
        enabled={sub.renewalDiscountEnabled}
        onToggle={(renewalDiscountEnabled) => set({ renewalDiscountEnabled })}
      >
        <Field label="Percentual de desconto" htmlFor="">
          <Input
            type="number"
            min={0}
            max={100}
            value={sub.renewalDiscountPercentage}
            onChange={(e) =>
              set({ renewalDiscountPercentage: Math.min(100, Math.max(0, Number(e.target.value))) })
            }
          />
        </Field>
      </ToggleCard>

      <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
        <p className="font-medium">Ações ao expirar</p>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={sub.expirationActions.kickFromGroup}
              onCheckedChange={(v) =>
                set({ expirationActions: { ...sub.expirationActions, kickFromGroup: !!v } })
              }
            />
            Remover do grupo/canal
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={sub.expirationActions.removeVipStatus}
              onCheckedChange={(v) =>
                set({ expirationActions: { ...sub.expirationActions, removeVipStatus: !!v } })
              }
            />
            Remover status VIP
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={sub.expirationActions.markAsNonVip}
              onCheckedChange={(v) =>
                set({ expirationActions: { ...sub.expirationActions, markAsNonVip: !!v } })
              }
            />
            Marcar como não-VIP
          </label>
        </div>
      </div>
    </div>
  );
}
