import { createFileRoute, redirect } from "@tanstack/react-router";

/** Aceite de order bump (GET público, sem login): cria (ou resolve, se já aceito
 *  antes) a cobrança-bump e redireciona pra página de status dela. Todo o trabalho
 *  acontece em `beforeLoad` — não há componente próprio, a página final é sempre a
 *  de status (cobranca-email/cobranca-whatsapp) pra onde o redirect aponta. */
export const Route = createFileRoute("/cobranca-bump/$cobrancaId/$configId")({
  beforeLoad: async ({ params }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { getPixProvider } = await import("@/lib/payments/instance");
    const { acceptOrderBump, statusUrlFor } = await import("@/services/cobranca-reminders");

    const db = getDb();
    const result = await acceptOrderBump(db, getPixProvider, params.cobrancaId, params.configId);

    if (result.ok) {
      const href = await statusUrlFor(db, result.channel, result.cobranca);
      throw redirect({ href });
    }

    if (result.reason === "not_pending") {
      // Cobrança-base já paga/expirada: manda pra página de status dela mesmo assim,
      // pra o pagador ver o estado real em vez de um erro seco.
      const href = await statusUrlFor(db, result.channel, result.cobranca);
      throw redirect({ href });
    }

    // config/cobrança inexistente ou link inválido — não há pra onde mandar o
    // pagador com contexto, cai pra home.
    throw redirect({ to: "/" });
  },
});
