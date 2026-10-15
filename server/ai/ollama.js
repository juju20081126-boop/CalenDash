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

/**
 * Never throws: anything that goes wrong means "not running". Each request gets
 * its own time limit, so a busy computer doesn't make a running Ollama look
 * stopped; a stopped one still answers instantly (the connection is refused).
 */
export async function detectOllama({ baseUrl = OLLAMA_URL, fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  try {
    const tags = await getJson(fetchImpl, `${baseUrl}/api/tags`, {}, AbortSignal.timeout(timeoutMs));
    const names = (tags.models || []).map((m) => m.name || m.model).filter(Boolean);
    const models = await Promise.all(names.map(async (name) => {
      try {
        const info = await getJson(fetchImpl, `${baseUrl}/api/show`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: name }),
        }, AbortSignal.timeout(timeoutMs));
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
