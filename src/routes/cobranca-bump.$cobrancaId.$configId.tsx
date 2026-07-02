import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Aceite de order bump (GET público, sem login): cria (ou resolve, se já aceito
 *  antes) a cobrança-bump e devolve o href de redirect pra página de status dela.
 *  Toda a lógica de servidor fica numa createServerFn — nunca importar db/payments
 *  direto dentro de `beforeLoad`, que também roda no client (SPA nav) e arrastaria
 *  esse código server-only (ex.: agent-base do proxy Fixie) pro bundle do browser,
 *  quebrando o build (visto em prod: "Agent is not exported by __vite-browser-external"). */
const resolveOrderBumpFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ cobrancaId: z.string(), configId: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { getPixProvider } = await import("@/lib/payments/instance");
    const { acceptOrderBump, statusUrlFor } = await import("@/services/cobranca-reminders");

    const db = getDb();
    const result = await acceptOrderBump(db, getPixProvider, data.cobrancaId, data.configId);

    if (result.ok) {
      return { href: await statusUrlFor(db, result.channel, result.cobranca) };
    }
    if (result.reason === "not_pending") {
      // Cobrança-base já paga/expirada: manda pra página de status dela mesmo assim,
      // pra o pagador ver o estado real em vez de um erro seco.
      return { href: await statusUrlFor(db, result.channel, result.cobranca) };
    }
    // config/cobrança inexistente ou link inválido — não há pra onde mandar o
    // pagador com contexto, cai pra home.
    return { href: "/" };
  });

export const Route = createFileRoute("/cobranca-bump/$cobrancaId/$configId")({
  beforeLoad: async ({ params }) => {
    const { href } = await resolveOrderBumpFn({ data: { cobrancaId: params.cobrancaId, configId: params.configId } });
    throw redirect({ href });
  },
});
