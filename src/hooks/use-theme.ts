import { useEffect, useState } from "react";

const STORAGE_KEY = "ultrapay-theme";

/** Shared dark/light theme controller. Persists to localStorage and toggles the
 * `dark` class on <html>. Initialises after mount to avoid SSR hydration mismatch. */
export function useTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  return { dark, toggle };
}
