import { useEffect, useState } from "react";

// Set by the desktop app's preload; missing in the browser version.
const api = typeof window !== "undefined" ? window.calendashDesktop?.updates ?? null : null;
const supported = !!api?.supported;

/** The desktop app's update state, kept current. `supported` is false on Mac, in dev and in the browser. */
export function useUpdates() {
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!supported) return undefined;
    let alive = true;
    api.getState().then((next) => { if (alive) setState(next); });
    const unsubscribe = api.onState((next) => { if (alive) setState(next); });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  return {
    supported,
    state,
    check: () => api?.check(),
    download: () => api?.download(),
    install: () => api?.install(),
  };
}
