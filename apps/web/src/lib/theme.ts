import { useEffect, useState } from "react";
import { useStore } from "./store";

export function useResolvedTheme(): "dark" | "light" {
  const theme = useStore((s) => s.theme);
  const [system, setSystem] = useState<"dark" | "light">(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark",
  );
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => setSystem(query.matches ? "light" : "dark");
    query.addEventListener("change", on);
    return () => query.removeEventListener("change", on);
  }, []);
  return theme === "system" ? system : theme;
}
