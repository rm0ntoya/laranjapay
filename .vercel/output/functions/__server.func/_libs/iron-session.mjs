import "./cookie.mjs";
import { u as unseal, d as defaults, s as seal } from "./iron-webcrypto.mjs";
import { c as crypto } from "./uncrypto.mjs";
var fourteenDaysInSeconds = 14 * 24 * 3600;
var currentMajorVersion = 2;
var versionDelimiter = "~";
function normalizeStringPasswordToMap(password) {
  return typeof password === "string" ? { 1: password } : password;
}
function parseSeal(seal2) {
  const [sealWithoutVersion, tokenVersionAsString] = seal2.split(versionDelimiter);
  const tokenVersion = tokenVersionAsString == null ? null : parseInt(tokenVersionAsString, 10);
  return { sealWithoutVersion, tokenVersion };
}
function createSealData(_crypto) {
  return async function sealData2(data, {
    password,
    ttl = fourteenDaysInSeconds
  }) {
    const passwordsMap = normalizeStringPasswordToMap(password);
    const mostRecentPasswordId = Math.max(
      ...Object.keys(passwordsMap).map(Number)
    );
    const passwordForSeal = {
      id: mostRecentPasswordId.toString(),
      secret: passwordsMap[mostRecentPasswordId]
    };
    const seal$1 = await seal(_crypto, data, passwordForSeal, {
      ...defaults,
      ttl: ttl * 1e3
    });
    return `${seal$1}${versionDelimiter}${currentMajorVersion}`;
  };
}
function createUnsealData(_crypto) {
  return async function unsealData2(seal2, {
    password,
    ttl = fourteenDaysInSeconds
  }) {
    const passwordsMap = normalizeStringPasswordToMap(password);
    const { sealWithoutVersion, tokenVersion } = parseSeal(seal2);
    try {
      const data = await unseal(_crypto, sealWithoutVersion, passwordsMap, {
        ...defaults,
        ttl: ttl * 1e3
      }) ?? {};
      if (tokenVersion === 2) {
        return data;
      }
      return { ...data.persistent };
    } catch (error) {
      if (error instanceof Error && /^(Expired seal|Bad hmac value|Cannot find password|Incorrect number of sealed components)/.test(
        error.message
      )) {
        return {};
      }
      throw error;
    }
  };
}
var sealData = createSealData(crypto);
var unsealData = createUnsealData(crypto);
export {
  sealData as s,
  unsealData as u
};
