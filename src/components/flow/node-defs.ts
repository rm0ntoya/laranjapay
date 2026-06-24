import type { NodeType } from "@/domain/flow/node-schema";

export interface NodeDef {
  type: NodeType;
  label: string;
  color: string; // classe tailwind de borda/realce
  outputs: string[]; // handles de saída deste nó
  // campos editáveis simples no painel (chave -> rótulo/tipo)
  fields: {
    key: string;
    label: string;
    kind: "text" | "textarea" | "number" | "buttons" | "select";
    options?: string[];
  }[];
}

export const NODE_DEFS: Record<NodeType, NodeDef> = {
  trigger_start: {
    type: "trigger_start",
    label: "Início /start",
    color: "border-emerald-500",
    outputs: ["next"],
    fields: [],
  },
  send_message: {
    type: "send_message",
    label: "Enviar mensagem",
    color: "border-sky-500",
    outputs: ["next"],
    fields: [
      { key: "text", label: "Texto", kind: "textarea" },
      { key: "buttons", label: "Botões", kind: "buttons" },
    ],
  },
  condition_button: {
    type: "condition_button",
    label: "Aguardar botão",
    color: "border-amber-500",
    outputs: [], // dinâmico: button_<value>
    fields: [],
  },
  create_pix_payment: {
    type: "create_pix_payment",
    label: "Gerar PIX",
    color: "border-primary",
    outputs: ["success"],
    fields: [
      { key: "productId", label: "Produto (id)", kind: "text" },
      { key: "amountCents", label: "Valor em centavos (mínimo 500 = R$ 5,00)", kind: "number" },
      { key: "expiresInMinutes", label: "Expira (min)", kind: "number" },
    ],
  },
  send_pix: {
    type: "send_pix",
    label: "Enviar PIX",
    color: "border-primary",
    outputs: ["next"],
    fields: [
      { key: "caption", label: "Texto antes do PIX", kind: "textarea" },
      { key: "paidButtonLabel", label: "Texto do botão", kind: "text" },
    ],
  },
  wait_payment: {
    type: "wait_payment",
    label: "Aguardar pagamento",
    color: "border-violet-500",
    outputs: ["paid", "expired"],
    fields: [{ key: "timeoutMinutes", label: "Timeout (min)", kind: "number" }],
  },
  deliver_access: {
    type: "deliver_access",
    label: "Liberar acesso",
    color: "border-emerald-600",
    outputs: [],
    fields: [
      { key: "deliveryType", label: "Tipo", kind: "select", options: ["fixed_link", "message"] },
      { key: "link", label: "Link", kind: "text" },
      { key: "message", label: "Mensagem", kind: "textarea" },
    ],
  },
};
