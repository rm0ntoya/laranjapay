import { useEffect, useRef } from "react";

const IDLE_MS = 5 * 60 * 1000; // 5 minutos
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

export function useIdleTimeout(onIdle: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (getRememberMe()) return; // usuário escolheu "lembrar de mim" — sem auto-logout

    const reset = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(onIdle, IDLE_MS);
    };

    reset();
    EVENTS.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      EVENTS.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [onIdle]);
}
