import nodeCrypto from "node:crypto";
const subtle = nodeCrypto.webcrypto?.subtle || {};
const randomUUID = () => {
  return nodeCrypto.randomUUID();
};
const getRandomValues = (array) => {
  return nodeCrypto.webcrypto.getRandomValues(array);
};
const _crypto = {
  randomUUID,
  getRandomValues,
  subtle
};
const crypto = /* @__PURE__ */ Object.freeze({
  __proto__: null,
  default: _crypto,
  getRandomValues,
  randomUUID,
  subtle
});
export {
  crypto as c
};
