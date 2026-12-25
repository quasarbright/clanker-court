import { useState, useMemo, useEffect } from "react";
import { CloseIcon } from "./Icons";
import { useDialog } from "./useDialog";
import {
  DEFAULT_MODEL,
  clearApiKey,
  clearSavedModel,
  getApiKey,
  getSavedModel,
  saveModel,
  setApiKey,
  validateApiKey,
} from "../store/settings";

async function fetchOpenRouterModels(): Promise<string[]> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { Authorization: `Bearer ${getApiKey()}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.data ?? [])
      .map((m: { id: string }) => m.id)
      .sort() as string[];
  } catch {
    return [];
  }
}

function fuzzyMatch(model: string, query: string): boolean {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const m = model.toLowerCase();
  let i = 0;
  for (const ch of q) {
    const idx = m.indexOf(ch, i);
    if (idx === -1) return false;
    i = idx + 1;
  }
  return true;
}

export function SettingsModal({ onClose, dismissable, onQuit, askToQuit = false }: { onClose: () => void; dismissable: boolean; onQuit?: () => void; askToQuit?: boolean }) {
  const [quitting, setQuitting] = useState(askToQuit);
  const [key, setKey] = useState(getApiKey());
  const savedModel = getSavedModel();
  const [modelQuery, setModelQuery] = useState(savedModel ?? DEFAULT_MODEL);
  const [rememberModel, setRememberModel] = useState(savedModel !== null && savedModel !== DEFAULT_MODEL ? true : savedModel !== null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [allModels, setAllModels] = useState<string[]>([DEFAULT_MODEL]);
  const [validating, setValidating] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);

  useEffect(() => {
    fetchOpenRouterModels().then((models) => {
      if (models.length > 0) setAllModels(models);
    });
  }, []);

  async function validateAndSave() {
    setValidating(true);
    setKeyError(null);
    const valid = await validateApiKey(key);
    setValidating(false);
    if (!valid) {
      setKeyError("That API key didn't work. Check it and try again.");
      return;
    }
    save();
  }

  const suggestions = useMemo(() => {
    const q = modelQuery.trim();
    if (!q) return allModels.slice(0, 50);
    return allModels.filter((m) => fuzzyMatch(m, q)).slice(0, 50);
  }, [modelQuery, allModels]);

  function save() {
    setApiKey(key);
    const model = modelQuery.trim() || DEFAULT_MODEL;
    if (rememberModel) {
      saveModel(model);
    } else {
      clearSavedModel();
      // Write to a session-scoped variable so getModel() returns it for this session
      // without persisting. We do this by temporarily writing then clearing on next load,
      // but simpler: just store it for the session via sessionStorage.
      sessionStorage.setItem("clanker.session.model", model);
    }
    onClose();
  }

  const dialog = useDialog(() => { if (dismissable) onClose(); });

  function removeKey() {
    clearApiKey();
    setKey("");
  }

  return (
    <div className="modal-backdrop" onClick={dismissable ? onClose : undefined}>
      <div ref={dialog} tabIndex={-1} className="panel sheet settings" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Settings</h2>
          {dismissable && <button className="icon" aria-label="Close" onClick={onClose}><CloseIcon /></button>}
        </div>
        <div className="sheet-body stack">

        <div>
          <label>
            OpenRouter API key <span style={{ color: "var(--danger)" }}>*</span>
          </label>
          <div className="field-row">
          <input
            type="password"
            value={key}
            onChange={(e) => { setKey(e.target.value); setKeyError(null); }}
            placeholder="sk-or-..."
            autoFocus={!key}
          />
          {key && <button className="danger" onClick={removeKey}>Remove</button>}
          </div>
            <p className="muted" style={{ fontSize: "0.9rem", margin: "6px 0 0" }}>
              Required. You can{" "}
              <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                create one at openrouter.ai/keys
              </a>
              . It's stored only in your browser and sent only to OpenRouter.
            </p>
          {keyError && (
            <p style={{ color: "var(--danger)", fontSize: "0.85rem", margin: "6px 0 0" }}>{keyError}</p>
          )}
        </div>

        <div style={{ position: "relative" }}>
          <label>Model</label>
          <input
            type="text"
            value={modelQuery}
            onChange={(e) => { setModelQuery(e.target.value); setShowSuggestions(true); }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder={DEFAULT_MODEL}
          />
          {showSuggestions && suggestions.length > 0 && (
            <div style={{
              position: "absolute", top: "100%", left: 0, right: 0, zIndex: 10,
              background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: 8,
              maxHeight: 200, overflowY: "auto", marginTop: 2,
            }}>
              {suggestions.map((m) => (
                <div
                  key={m}
                  onMouseDown={() => { setModelQuery(m); setShowSuggestions(false); }}
                  style={{
                    padding: "8px 12px", cursor: "pointer", fontSize: "0.88rem",
                    fontFamily: "monospace", borderBottom: "1px solid var(--line)",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--panel)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "")}
                >
                  {m}
                </div>
              ))}
            </div>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={rememberModel}
              onChange={(e) => setRememberModel(e.target.checked)}
              style={{ width: "auto" }}
            />
            Remember my choice
          </label>
        </div>

        <div className="row" style={{ justifyContent: "flex-end" }}>
          {dismissable && <button onClick={onClose}>Cancel</button>}
          <button className="primary" onClick={validateAndSave} disabled={!key.trim() || validating}>
            {validating ? "Checking key..." : "Save"}
          </button>
        </div>
        {onQuit && (
          <div className="quit">
            <p>This ends the trial, and the case can't be played again.</p>
            {quitting ? (
              <>
                <button onClick={() => setQuitting(false)}>Keep Playing</button>
                <button className="danger" onClick={() => { onClose(); onQuit(); }}>Quit Trial</button>
              </>
            ) : (
              <button className="danger" onClick={() => setQuitting(true)}>Quit Trial...</button>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

export function ApiKeyGate({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
