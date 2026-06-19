import { r as reactExports } from "../_libs/react.mjs";
const IDLE_MS = 5 * 60 * 1e3;
const REMEMBER_KEY = "lp_remember_me";
function getRememberMe() {
  try {
    return localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return false;
  }
}
function setRememberMe(v) {
  try {
    if (v) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
  }
}
function clearRememberMe() {
  try {
    localStorage.removeItem(REMEMBER_KEY);
  } catch {
  }
}
const EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"];
function useIdleTimeout(onIdle) {
  const timerRef = reactExports.useRef(null);
  reactExports.useEffect(() => {
    if (getRememberMe()) return;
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
export {
  clearRememberMe as c,
  setRememberMe as s,
  useIdleTimeout as u
};
