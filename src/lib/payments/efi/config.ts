/** URLs base da API Pix da Efí (efipay). mTLS obrigatório em toda chamada nas duas. */
export const EFI_PROD_BASE_URL = 'https://pix.api.efipay.com.br';
export const EFI_SANDBOX_BASE_URL = 'https://pix-h.api.efipay.com.br';

/** Config comum a auth/http/address-keys. `sandbox` seleciona a base URL. */
export interface EfiConfig {
  clientId: string;
  clientSecret: string;
  /** Certificado de cliente .p12 (container PKCS#12) em base64. */
  pfxBase64: string;
  /** Senha do .p12. Default '' — o certificado fornecido não veio com senha declarada. */
  pfxPassphrase?: string;
  sandbox: boolean;
  /** Injetável em teste — substitui o fetch mTLS via node:https por um mock. */
  fetchImpl?: typeof fetch;
}

export function efiBaseUrl(sandbox: boolean): string {
  return sandbox ? EFI_SANDBOX_BASE_URL : EFI_PROD_BASE_URL;
}
