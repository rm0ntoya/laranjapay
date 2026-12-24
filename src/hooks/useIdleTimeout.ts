import { useEffect, useRef } from "react";

/** Fallback usado só antes de a preferência do servidor chegar. É o valor que este hook
 *  aplicava hardcoded antes da feature de logout configurável. */
const IDLE_MS_PADRAO = 5 * 60 * 1000;
const REMEMBER_KEY = "lp_remember_me";

export function getRememberMe(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return false;
  }
}

export function setRememberMe(v: boolean) {
  try {
    if (v) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {}
}

export function clearRememberMe() {
  try {
    localStorage.removeItem(REMEMBER_KEY);
  } catch {}
}

const EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"] as const;

export interface IdleTimeoutOptions {
  /** 'app' = PWA instalado: nunca desloga por inatividade. */
  mode?: "app" | "web";
  /** Preferência do usuário; enquanto não carregou, o hook usa o padrão de 5 minutos. */
  enabled?: boolean;
  minutes?: number;
}

/** Logout por inatividade no navegador.
 *
 *  Três coisas desligam o timer, nesta ordem: rodar como PWA instalado, a preferência do
 *  usuário em /app/config/seguranca, e o legado "lembrar de mim" do login (que é anterior ao
 *  login, quando ainda não dá para ler a preferência da conta).
 *
 *  O timer é só a metade cliente da história: quem realmente derruba a sessão é a expiração
 *  do cookie no servidor. Ele existe para uma aba aberta e parada não continuar parecendo
 *  logada depois de o cookie morrer. */
export function useIdleTimeout(onIdle: () => void, opts: IdleTimeoutOptions = {}) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { mode, enabled, minutes } = opts;

  useEffect(() => {
    if (mode === "app") return; // app instalado fica logado até logout manual
    if (enabled === false) return; // usuário desligou nas configurações
    if (getRememberMe()) return; // legado: "lembrar de mim" marcado no login

    const idleMs = minutes && minutes > 0 ? minutes * 60 * 1000 : IDLE_MS_PADRAO;

    const reset = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(onIdle, idleMs);
    };

    reset();
    EVENTS.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      EVENTS.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [onIdle, mode, enabled, minutes]);
}
