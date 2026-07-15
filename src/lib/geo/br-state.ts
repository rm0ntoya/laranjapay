/**
 * Estado (UF) do IP quando o país é Brasil — o ipinfo Lite (usado pro país em
 * `lookupGeo`) explicitamente NÃO inclui região/estado nesse tier. Complementa
 * com ip-api.com (grátis, sem token, só suporta HTTP no tier free — aceitável
 * aqui porque é uma chamada servidor-servidor sobre um IP público, não dado
 * sensível do usuário). Fail-open em qualquer erro.
 */
export interface BrStateInfo {
  code: string; // ex.: "SP"
  name: string; // ex.: "São Paulo"
}

export async function lookupBrazilState(ip: string | null | undefined): Promise<BrStateInfo | null> {
  if (!ip) return null;
  if (ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.')) return null;

  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode,region,regionName`,
      { signal: AbortSignal.timeout(3000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      status?: string;
      countryCode?: string;
      region?: string;
      regionName?: string;
    };
    if (json.status !== 'success' || json.countryCode !== 'BR' || !json.region) return null;
    return { code: json.region, name: json.regionName ?? json.region };
  } catch (err) {
    console.error('[ip-api] falha na consulta de estado (BR)', String(err));
    return null;
  }
}

/** Nome do arquivo de bandeira (repositório pierrelapalu/icones-bandeiras-br-uf,
 *  dist/circle/png-800) por UF — checado 1:1 contra o índice real do repo. */
const UF_FLAG_FILE: Record<string, string> = {
  AC: '02-acre-circle@4x.png',
  AL: '03-alagoas-circle@4x.png',
  AP: '04-amapa-circle@4x.png',
  AM: '05-amazonas-circle@4x.png',
  BA: '06-bahia-circle@4x.png',
  CE: '07-ceara-circle@4x.png',
  DF: '08-distrito-federal-circle@4x.png',
  ES: '09-espirito-santo-circle@4x.png',
  GO: '10-goias-circle@4x.png',
  MA: '11-maranhao-circle@4x.png',
  MT: '12-mato-grosso-circle@4x.png',
  MS: '13-mato-grosso-do-sul-circle@4x.png',
  MG: '14-minas-gerais-circle@4x.png',
  PA: '15-para-circle@4x.png',
  PB: '16-paraiba-circle@4x.png',
  PR: '17-parana-circle@4x.png',
  PE: '18-pernambuco-circle@4x.png',
  PI: '19-piaui-circle@4x.png',
  RJ: '20-rio-de-janeiro-circle@4x.png',
  RN: '21-rio-grande-do-norte-circle@4x.png',
  RS: '22-rio-grande-do-sul-circle@4x.png',
  RO: '23-rondonia-circle@4x.png',
  RR: '24-roraima-circle@4x.png',
  SC: '25-santa-catarina-circle@4x.png',
  SP: '26-sao-paulo-circle@4x.png',
  SE: '27-sergipe-circle@4x.png',
  TO: '28-tocantins-circle@4x.png',
};

const FLAG_BASE_URL =
  'https://raw.githubusercontent.com/pierrelapalu/icones-bandeiras-br-uf/master/dist/circle/png-800/';

/** URL da bandeira circular do estado (png-800) — null se a UF não bater com nenhuma das 27. */
export function ufFlagUrl(ufCode: string | null | undefined): string | null {
  if (!ufCode) return null;
  const file = UF_FLAG_FILE[ufCode.toUpperCase()];
  return file ? `${FLAG_BASE_URL}${file}` : null;
}
