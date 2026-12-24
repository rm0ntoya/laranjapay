/** Detecta se a página está rodando como PWA instalado (aberto pelo ícone na tela inicial)
 *  em vez de numa aba do navegador.
 *
 *  No iOS os dois sinais são necessários: Safari só passou a suportar `display-mode:
 *  standalone` em versões recentes e ainda expõe o legado `navigator.standalone`. O
 *  User-Agent não serve — é idêntico nos dois casos.
 *
 *  Vale lembrar que, no iOS, o PWA da tela inicial tem cookie jar separado do Safari: o
 *  primeiro login feito dentro do app já chega aqui com `true`, e a sessão do navegador não
 *  vaza para o app nem o contrário. */
export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const iosLegacy = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const displayMode =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches);
  return iosLegacy || displayMode;
}
