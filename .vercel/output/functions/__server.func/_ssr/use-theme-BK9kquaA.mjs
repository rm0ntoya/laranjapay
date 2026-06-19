import { r as reactExports } from "../_libs/react.mjs";
const STORAGE_KEY = "ultrapay-theme";
function useTheme() {
  const [dark, setDark] = reactExports.useState(false);
  reactExports.useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
      } catch {
      }
      return next;
    });
  };
  return { dark, toggle };
}
export {
  useTheme as u
};
