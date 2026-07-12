import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTransfer } from "@/components/app/TransferModals";

export const Route = createFileRoute("/app/enviar")({
  head: () => ({ meta: [{ title: "Enviar via PIX — LaranjaPay" }] }),
  component: Enviar,
});

/** Rota histórica mantida só por compatibilidade de link (ex.: "Enviar PIX" em
 *  Contatos usava `<Link to="/app/enviar">`). O fluxo de envio real é o SendModal
 *  (`@/components/app/TransferModals`) — mesmo usado pelos botões "Enviar" do
 *  dashboard e da navegação — que lê saldo real por carteira e tem seletor de
 *  carteira. A versão antiga desta página tinha sua própria implementação com
 *  saldo mockado (`user.saldo` de `lib/mock-data`) e nome de destinatário
 *  hardcoded, nunca sincronizada com o backend real — causava saques que
 *  pareciam ter saldo (mock) e falhavam no backend (saldo real da carteira). */
function Enviar() {
  const navigate = useNavigate();
  const { openSend } = useTransfer();

  useEffect(() => {
    navigate({ to: "/app", replace: true });
    openSend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
