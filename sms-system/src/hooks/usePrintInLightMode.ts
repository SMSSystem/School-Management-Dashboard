import { useEffect } from "react";

// While this page prints, it prints in light colours: the app's dark mode uses light text, and browsers drop background
// colours when printing, so a dark-mode printout would be pale grey on white paper. The `dark` class is taken off
// <html> just before printing and put back just after; nothing is saved, so the person's theme setting is unchanged.
export function usePrintInLightMode(): void {
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains("dark");
      if (wasDark) root.classList.remove("dark");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      after();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
}
