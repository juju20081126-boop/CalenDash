import { useEffect, useRef, useState } from "react";
import { LuKeyRound, LuCpu, LuGlobe, LuRefreshCw, LuTerminal, LuHardDrive } from "react-icons/lu";
import { Button, Segmented } from "./ui.jsx";
import { saveSource, clearSource, getSource } from "../utils/aiSource.js";
import { PROVIDERS, guessProvider, getProvider, GITHUB_RETIRED, GITHUB_RETIRED_MESSAGE } from "../../server/ai/providers.js";

const KINDS = [["key", "API key"], ["ollama", "Local AI"], ["agent", "Agent CLI"]];
const OTHER = "__other";

async function getJson(path) {
  const res = await fetch(path, { headers: { "X-CalenDash": "1" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
  return body;
}

/**
 * Copilot's "AI source" settings: an API key, a local Ollama model, or an
 * agent CLI installed on this computer. Calls onSaved(source) / onRemoved().
 */
export default function AiSourceSettings({ source, onSaved, onRemoved }) {
  const rootRef = useRef(null);
  const [kind, setKind] = useState(source.kind || "key");
  const [error, setError] = useState("");

  // The dialog doesn't move focus itself, so the form takes it when it opens, on the
  // source in use. Otherwise keys still go to the button behind the dialog.
  useEffect(() => {
    rootRef.current?.querySelector("[aria-selected='true']")?.focus();
  }, []);

  // API key
  const [apiKey, setApiKey] = useState(source.apiKey);
  const [provider, setProvider] = useState(source.provider || "openai");
  const [providerPicked, setProviderPicked] = useState(!!source.provider && source.provider !== guessProvider(source.apiKey));
  const [baseUrl, setBaseUrl] = useState(source.baseUrl);
  const [model, setModel] = useState(source.model);

  // What's installed on this computer (Ollama, agents), fetched when needed
  const [detected, setDetected] = useState(null);
  const [ollamaModel, setOllamaModel] = useState(source.ollamaModel);
  const [agent, setAgent] = useState(source.agent);
  const [agentModel, setAgentModel] = useState(source.agentModel);
  const [agentModels, setAgentModels] = useState({});
  const [typingModel, setTypingModel] = useState(false);

  useEffect(() => {
    if (kind === "key" || detected) return undefined;
    let live = true;
    getJson("/api/ai/detect")
      .then((d) => live && setDetected(d))
      .catch((e) => live && setDetected({ error: e.message }));
    return () => { live = false; };
  }, [kind, detected]);

  useEffect(() => {
    if (kind !== "agent" || !agent || agentModels[agent]) return undefined;
    let live = true;
    getJson(`/api/ai/models?agent=${encodeURIComponent(agent)}`)
      .then((d) => live && setAgentModels((m) => ({ ...m, [agent]: d.models })))
      .catch(() => live && setAgentModels((m) => ({ ...m, [agent]: [] })));
    return () => { live = false; };
  }, [kind, agent, agentModels]);

  const recheck = () => {
    setDetected(null);
    setAgentModels({});
  };

  const onKeyChange = (value) => {
    setApiKey(value);
    setError("");
    const guess = guessProvider(value);
    if (!providerPicked || guess === GITHUB_RETIRED) setProvider(guess);
  };

  const providerInfo = getProvider(provider);
  const retired = provider === GITHUB_RETIRED;
  const ollama = detected?.ollama;
  const toolModels = (ollama?.models || []).filter((m) => m.tools);
  const agents = detected?.agents || [];
  const chosenAgent = agents.find((a) => a.id === agent);
  const models = agentModels[agent];
  const knownModel = !agentModel || (models || []).some((m) => m.id === agentModel);
  const showModelBox = typingModel || (!!models && !knownModel);

  const save = () => {
    if (kind === "key") {
      const k = apiKey.trim();
      if (!k) return setError("Paste an API key first.");
      if (retired) return setError(GITHUB_RETIRED_MESSAGE);
      if (provider === "custom" && !baseUrl.trim()) return setError("Enter the provider's address, like https://api.example.com/v1.");
      if (provider === "custom" && !model.trim()) return setError("Enter the model name to use.");
      saveSource({ kind, apiKey: k, provider, baseUrl: provider === "custom" ? baseUrl : "", model });
    } else if (kind === "ollama") {
      const name = ollamaModel || toolModels[0]?.name;
      if (!name) return setError("Choose an Ollama model first.");
      saveSource({ kind, ollamaModel: name });
    } else {
      if (!chosenAgent?.found) return setError("Choose an installed agent first.");
      saveSource({ kind, agent, agentModel });
    }
    setError("");
    onSaved(getSource());
    return undefined;
  };

  const remove = () => {
    clearSource();
    onRemoved();
  };

  return (
    <div className="chat-settings-inner" ref={rootRef}>
      <Segmented size="sm" label="AI source" options={KINDS} value={kind} onChange={(k) => { setKind(k); setError(""); }} />

      {kind === "key" && (
        <>
          <label className="chat-settings-label" htmlFor="ai-key"><LuKeyRound /> API key</label>
          <input id="ai-key" className="input input-sm" type="password" autoComplete="off" placeholder="Paste any AI provider's API key"
            value={apiKey} onChange={(e) => onKeyChange(e.target.value)} />
          {retired ? (
            <div className="chat-key-error">{GITHUB_RETIRED_MESSAGE}</div>
          ) : (
            <>
              <label className="chat-settings-label" htmlFor="ai-provider"><LuGlobe /> Provider</label>
              <select id="ai-provider" className="input input-sm" value={provider}
                onChange={(e) => { setProvider(e.target.value); setProviderPicked(true); setError(""); }}>
                {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              {provider === "custom" && (
                <input className="input input-sm" aria-label="Provider address" placeholder="Address, e.g. https://api.mistral.ai/v1"
                  value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              )}
              <label className="chat-settings-label" htmlFor="ai-model"><LuCpu /> Model</label>
              <input id="ai-model" className="input input-sm"
                placeholder={providerInfo?.defaultModel ? `Default: ${providerInfo.defaultModel}` : "Model name (required)"}
                value={model} onChange={(e) => setModel(e.target.value)} />
            </>
          )}
        </>
      )}

      {kind === "ollama" && (
        <>
          <div className="chat-settings-label"><LuHardDrive /> Ollama on this computer</div>
          {!detected && <p className="chat-source-note">Looking for Ollama…</p>}
          {detected?.error && <p className="chat-source-note">Couldn't check: {detected.error}</p>}
          {ollama && !ollama.running && (
            <p className="chat-source-note">
              Ollama isn't running. Get it free at <a href="https://ollama.com" target="_blank" rel="noreferrer">ollama.com</a>, open it, then press Check again.
            </p>
          )}
          {ollama?.running && !toolModels.length && (
            <p className="chat-source-note">
              None of your Ollama models can propose changes. Install one from{" "}
              <a href="https://ollama.com/search?c=tools" target="_blank" rel="noreferrer">ollama.com's tools list</a>, then press Check again.
            </p>
          )}
          {toolModels.length > 0 && (
            <select className="input input-sm" aria-label="Ollama model" value={ollamaModel || toolModels[0].name}
              onChange={(e) => setOllamaModel(e.target.value)}>
              {toolModels.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
            </select>
          )}
        </>
      )}

      {kind === "agent" && (
        <>
          <div className="chat-settings-label"><LuTerminal /> Agent CLIs on this computer</div>
          {!detected && <p className="chat-source-note">Looking for installed agents…</p>}
          {detected?.error && <p className="chat-source-note">Couldn't check: {detected.error}</p>}
          {detected && !detected.error && (
            <div className="chat-agent-list" role="radiogroup" aria-label="Agent">
              {agents.map((a) => (
                <label key={a.id} className={`chat-agent-option ${agent === a.id ? "is-selected" : ""} ${a.found ? "" : "is-missing"}`}>
                  <input type="radio" name="ai-agent" value={a.id} checked={agent === a.id} disabled={!a.found}
                    onChange={() => { setAgent(a.id); setAgentModel(""); setTypingModel(false); setError(""); }} />
                  <span>{a.label}</span>
                  <span className="chat-agent-version">{a.found ? a.version || "installed" : "not installed"}</span>
                </label>
              ))}
            </div>
          )}
          {chosenAgent?.found && (
            <>
              <label className="chat-settings-label" htmlFor="ai-agent-model"><LuCpu /> Model</label>
              <select id="ai-agent-model" className="input input-sm" disabled={!models}
                value={showModelBox ? OTHER : agentModel}
                onChange={(e) => {
                  const v = e.target.value;
                  setTypingModel(v === OTHER);
                  setAgentModel(v === OTHER ? "" : v);
                }}>
                {!models && <option value={agentModel}>Loading models…</option>}
                {models && <option value="">Default</option>}
                {models?.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                {models && <option value={OTHER}>Other…</option>}
              </select>
              {showModelBox && (
                <input className="input input-sm" aria-label="Model name" placeholder="Model name"
                  value={agentModel} onChange={(e) => setAgentModel(e.target.value)} />
              )}
              <p className="chat-source-note">Smaller models (like Flash or Haiku) answer in seconds; bigger ones can take a minute or more.</p>
              {chosenAgent.readOnlyNote && (
                <p className="chat-source-note">
                  {typeof chosenAgent.readOnlyNote === "string"
                    ? chosenAgent.readOnlyNote
                    : "Read-only: this agent can read files on your computer, but can't change them or go online."}
                </p>
              )}
            </>
          )}
        </>
      )}

      {error && <div className="chat-key-error">{error}</div>}
      <div className="chat-settings-actions">
        <Button variant="primary" size="sm" onClick={save}>Save</Button>
        {kind !== "key" && <Button variant="ghost" size="sm" icon={<LuRefreshCw />} onClick={recheck}>Check again</Button>}
        {source.kind && <Button variant="ghost-danger" size="sm" onClick={remove}>Turn off</Button>}
      </div>
    </div>
  );
}
