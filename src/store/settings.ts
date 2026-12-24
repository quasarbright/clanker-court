const KEY_STORAGE = "clanker.openrouter.key";

export async function validateApiKey(key: string): Promise<boolean> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${key.trim()}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}
const MODEL_STORAGE = "clanker.openrouter.model";

export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";

// "Remember my choice" also saved the old default for people who never picked a model.
// Move them to the new default once. Anyone who picks the old one again after this keeps it.
const OLD_DEFAULT_MODEL = "openai/gpt-4o-mini";
const MOVED_OFF_OLD_DEFAULT = "clanker.openrouter.movedOffGpt4oMini";
if (!localStorage.getItem(MOVED_OFF_OLD_DEFAULT)) {
  if (localStorage.getItem(MODEL_STORAGE) === OLD_DEFAULT_MODEL) localStorage.removeItem(MODEL_STORAGE);
  localStorage.setItem(MOVED_OFF_OLD_DEFAULT, "1");
}

export function getApiKey(): string {
  return localStorage.getItem(KEY_STORAGE) ?? "";
}

export function setApiKey(key: string): void {
  localStorage.setItem(KEY_STORAGE, key.trim());
}

export function clearApiKey(): void {
  localStorage.removeItem(KEY_STORAGE);
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

export function getSavedModel(): string | null {
  return localStorage.getItem(MODEL_STORAGE);
}

export function saveModel(model: string): void {
  localStorage.setItem(MODEL_STORAGE, model.trim());
}

export function clearSavedModel(): void {
  localStorage.removeItem(MODEL_STORAGE);
}

// Runtime model — prefers localStorage (remembered), then sessionStorage (this session only), then default.
export function getModel(): string {
  return (
    localStorage.getItem(MODEL_STORAGE) ??
    sessionStorage.getItem("clanker.session.model") ??
    DEFAULT_MODEL
  );
}
