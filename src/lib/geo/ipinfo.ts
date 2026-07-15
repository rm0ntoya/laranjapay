export interface GeoInfo {
  country: string;
  countryCode: string;
  continent: string;
  continentCode: string;
}

/**
 * Consulta país/continente do IP via ipinfo Lite API
 * (https://ipinfo.io/developers/lite-api). Requer a env var IPINFO_TOKEN —
 * sem token configurado, a feature degrada silenciosamente (retorna null,
 * nunca quebra o fluxo que chamou). Fail-open em qualquer erro de rede/parse.
 */
export async function lookupGeo(ip: string | null | undefined): Promise<GeoInfo | null> {
  if (!ip) return null;
  // loopback/local nunca resolve em produção real, evita chamada inútil
  if (ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.')) return null;

  const token = process.env.IPINFO_TOKEN;
  if (!token) return null;

  try {
    const res = await fetch(`https://api.ipinfo.io/lite/${encodeURIComponent(ip)}?token=${token}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      country?: string;
      country_code?: string;
      continent?: string;
      continent_code?: string;
    };
    if (!json.country_code) return null;

    return {
      country: json.country ?? '',
      countryCode: json.country_code,
      continent: json.continent ?? '',
      continentCode: json.continent_code ?? '',
    };
  } catch (err) {
    console.error('[ipinfo] falha na consulta de geolocalização', String(err));
    return null;
  }
}

/**
 * Converte um código de país ISO 3166-1 alpha-2 (ex.: "BR") no emoji da
 * bandeira correspondente, via Regional Indicator Symbols — sem depender de
 * nenhum asset de imagem.
 */
export function countryFlagEmoji(countryCode: string | null | undefined): string {
  if (!countryCode || countryCode.length !== 2) return '🏳️';
  const codePoints = countryCode
    .toUpperCase()
    .split('')
    .map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}
