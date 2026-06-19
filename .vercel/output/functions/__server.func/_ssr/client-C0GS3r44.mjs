import { P as Postgres } from "../_libs/postgres.mjs";
import { s as schema } from "./index-B56J1pmb.mjs";
import { d as drizzle } from "../_libs/drizzle-orm.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./api-request-logs-D-xNcQIL.mjs";
import "./contas-DDIxwOxx.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./security-_znQzrXR.mjs";
import "./kyc-B4OyuALy.mjs";
import "./payment-links-DNqLy5sm.mjs";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./contatos-BEzs5q0h.mjs";
import "./tickets-BI66Bh2a.mjs";
import "./notificacoes-DcfE2_HS.mjs";
import "./login-events-n3_FXNMM.mjs";
import "./fees-Di-fo66A.mjs";
import "./webhook-deliveries-Cjgdvpl4.mjs";
const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_TEST;
if (!url) throw new Error("DATABASE_URL not set");
const queryClient = Postgres(url, { max: 10 });
const db = drizzle(queryClient, { schema });
export {
  db,
  queryClient
};
