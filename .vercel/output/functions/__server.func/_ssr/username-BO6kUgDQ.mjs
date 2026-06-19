const USERNAME_RESERVED = [
  "admin",
  "suporte",
  "ultrapay",
  "laranajapay",
  "ajuda",
  "root",
  "contato",
  "api",
  "www",
  "system",
  "oficial",
  "help",
  "support"
];
const RE = /^[a-z0-9](?:[a-z0-9_]*[a-z0-9])?$/;
function normalizeUsername(input) {
  return input.trim().replace(/^@+/, "").toLowerCase();
}
function validateUsername(u) {
  if (u.length < 3 || u.length > 20) return { ok: false, error: "use de 3 a 20 caracteres" };
  if (!RE.test(u)) return { ok: false, error: "use letras, números e _ (sem começar/terminar com _)" };
  if (u.includes("__")) return { ok: false, error: "não use _ duplicado" };
  if (USERNAME_RESERVED.includes(u)) return { ok: false, error: "nome de usuário reservado" };
  return { ok: true };
}
export {
  normalizeUsername as n,
  validateUsername as v
};
