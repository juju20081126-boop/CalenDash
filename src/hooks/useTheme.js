import { useState, useEffect, useCallback, useRef } from "react";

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

  // Ease light <-> dark instead of an abrupt brightness jump. Skipped on first
  // paint so the page doesn't fade in from the wrong theme.
  const firstPaint = useRef(true);
  useEffect(() => {
    const root = document.documentElement;
    let timer;
    if (!firstPaint.current) {
      root.setAttribute("data-theme-changing", "");
      timer = setTimeout(() => root.removeAttribute("data-theme-changing"), 400);
    }
    firstPaint.current = false;
    if (dark) root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    return () => clearTimeout(timer);
  }, [dark]);

  const setMode = useCallback((next) => {
    setModeState(next);
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  }, []);

  const toggle = useCallback(() => setMode(dark ? "light" : "dark"), [dark, setMode]);

  return { dark, mode, setMode, toggle };
}
