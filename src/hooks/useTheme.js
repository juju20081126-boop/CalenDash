import { useState, useEffect, useCallback } from "react";

const KEY = "theme";
const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");

function readMode() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch { /* ignore */ }
  return "system";
}

/** mode: "light" | "dark" | "system" (follows the operating system). */
export function useTheme() {
  const [mode, setModeState] = useState(readMode);
  const [systemDark, setSystemDark] = useState(() => !!media()?.matches);

  useEffect(() => {
    const mq = media();
    if (!mq) return undefined;
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const dark = mode === "dark" || (mode === "system" && systemDark);

  useEffect(() => {
    if (dark) document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
  }, [dark]);

  const setMode = useCallback((next) => {
    setModeState(next);
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  }, []);

  const toggle = useCallback(() => setMode(dark ? "light" : "dark"), [dark, setMode]);

  return { dark, mode, setMode, toggle };
}
