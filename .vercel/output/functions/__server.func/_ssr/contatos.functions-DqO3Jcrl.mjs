import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "node:stream";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const PIX_KEY_TYPE_TO_LABEL = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  random: "Aleatória"
};
const LABEL_TO_PIX_KEY_TYPE = {
  cpf: "cpf",
  cnpj: "cnpj",
  "e-mail": "email",
  email: "email",
  telefone: "phone",
  phone: "phone",
  aleatória: "random",
  aleatoria: "random",
  random: "random"
};
function pixKeyTypeToLabel(pixKeyType) {
  return PIX_KEY_TYPE_TO_LABEL[pixKeyType] ?? pixKeyType;
}
function labelToPixKeyType(tipoChave) {
  const mapped = LABEL_TO_PIX_KEY_TYPE[tipoChave.trim().toLowerCase()];
  return mapped ?? "random";
}
const listarContatosFn_createServerFn_handler = createServerRpc({
  id: "73258043da6510bc3e8e6203ae144cbff13fa6343b0efa5fcd82f548442e2cd6",
  name: "listarContatosFn",
  filename: "src/lib/api/contatos.functions.ts"
}, (opts) => listarContatosFn.__executeServer(opts));
const listarContatosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarContatosFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarContatos
  } = await import("./contatos-BaUn3m2B.mjs");
  const db = getDb();
  const userId = context.userId;
  const contatos = await listarContatos(db, userId);
  return contatos.map((c) => ({
    id: c.id,
    nome: c.nome,
    chave: c.pixKey,
    tipoChave: pixKeyTypeToLabel(c.pixKeyType)
  }));
});
const criarContatoFn_createServerFn_handler = createServerRpc({
  id: "b981a1ea4b6abc1faef3940dda20c276b21811ade29f4fdbb6ff8e3ad710a4b1",
  name: "criarContatoFn",
  filename: "src/lib/api/contatos.functions.ts"
}, (opts) => criarContatoFn.__executeServer(opts));
const criarContatoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  nome: stringType().min(1),
  chave: stringType().min(1),
  tipoChave: stringType()
})).handler(criarContatoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    salvarContato
  } = await import("./contatos-BaUn3m2B.mjs");
  const db = getDb();
  const userId = context.userId;
  const contato = await salvarContato(db, userId, {
    nome: data.nome,
    pixKey: data.chave,
    pixKeyType: labelToPixKeyType(data.tipoChave),
    banco: null
  });
  return {
    id: contato.id,
    nome: contato.nome,
    chave: contato.pixKey,
    tipoChave: pixKeyTypeToLabel(contato.pixKeyType)
  };
});
const removerContatoFn_createServerFn_handler = createServerRpc({
  id: "37c115a3f02aeb46639593779241337e34b8ece920fc984a474bc84dcc8ab8c0",
  name: "removerContatoFn",
  filename: "src/lib/api/contatos.functions.ts"
}, (opts) => removerContatoFn.__executeServer(opts));
const removerContatoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(removerContatoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    excluirContato
  } = await import("./contatos-BaUn3m2B.mjs");
  const db = getDb();
  const userId = context.userId;
  await excluirContato(db, userId, data.id);
  return {
    ok: true
  };
});
export {
  criarContatoFn_createServerFn_handler,
  listarContatosFn_createServerFn_handler,
  removerContatoFn_createServerFn_handler
};
