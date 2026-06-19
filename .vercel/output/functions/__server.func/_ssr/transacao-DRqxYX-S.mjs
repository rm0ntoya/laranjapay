import { centsToReais } from "./money-BjVQQeBy.mjs";
const STATUS = {
  completed: "concluido",
  confirmed: "concluido",
  pending_payment: "pendente",
  processing: "pendente",
  failed: "falhou",
  rejected: "falhou",
  expired: "falhou"
};
function toTxView(t) {
  return {
    id: t.id,
    tipo: t.direcao === "cash_in" ? "recebido" : "enviado",
    status: STATUS[t.estado] ?? "pendente",
    contraparte: t.contraparte ?? "LaranjaPay",
    valor: centsToReais(t.valorBaseCents),
    data: t.createdAt.toISOString()
  };
}
export {
  toTxView
};
