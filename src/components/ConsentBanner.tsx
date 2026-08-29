import { useEffect, useState } from 'react';
import { getConsent, setConsent, initAnalytics } from '@/lib/analytics/client';

/**
 * Aparece só para quem ainda não escolheu. A escolha vive em localStorage —
 * não há cookie próprio antes do aceite, que é justamente o ponto: sob
 * Consent Mode v2 o gtag carrega negado e só passa a medir depois do "Aceitar".
 */
export function ConsentBanner() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    initAnalytics();
    setVisivel(getConsent() === null);
  }, []);

  if (!visivel) return null;

  function decidir(granted: boolean) {
    setConsent(granted);
    setVisivel(false);
  }

  return (
    <div
      role="dialog"
      aria-label="Preferências de cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 p-4 backdrop-blur"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Usamos cookies para entender como as pessoas usam o LaranjaPay e melhorar o
          cadastro. Nada disso identifica você pessoalmente.{' '}
          <a href="/privacidade" className="underline">
            Política de privacidade
          </a>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => decidir(false)}
            className="rounded-lg border border-border px-4 py-2 text-sm transition hover:bg-accent"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => decidir(true)}
            className="rounded-lg bg-lp-orange px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110"
          >
            Aceitar
          </button>
        </div>
      </div>
    </div>
  );
}
