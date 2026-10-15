/**
 * Finds a local Ollama and the models it has installed. Only models that
 * report the "tools" capability can propose changes, so the page offers those.
 */
export const OLLAMA_URL = "http://127.0.0.1:11434";

async function getJson(fetchImpl, url, init, signal) {
  const res = await fetchImpl(url, { ...init, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Never throws: anything that goes wrong means "not running". */
export async function detectOllama({ baseUrl = OLLAMA_URL, fetchImpl = fetch, timeoutMs = 1500 } = {}) {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const tags = await getJson(fetchImpl, `${baseUrl}/api/tags`, {}, signal);
    const names = (tags.models || []).map((m) => m.name || m.model).filter(Boolean);
    const models = await Promise.all(names.map(async (name) => {
      try {
        const info = await getJson(fetchImpl, `${baseUrl}/api/show`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: name }),
        }, signal);
        return { name, tools: Array.isArray(info.capabilities) && info.capabilities.includes("tools") };
      } catch {
        return { name, tools: false };
      }
    }));
    return { running: true, models };
  } catch {
    return { running: false, models: [] };
  }
}
