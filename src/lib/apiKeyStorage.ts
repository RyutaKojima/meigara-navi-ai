"use client";

export const GEMINI_API_KEY_STORAGE_KEY = "meigara-navi-ai:gemini-api-key";
export const GEMINI_MODEL_STORAGE_KEY = "meigara-navi-ai:gemini-model";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const GEMINI_MODEL_PRESETS = [
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-4-hydrogen",
  "gemini-4-helium",
] as const;

export function normalizeModelName(raw: string): string {
  return raw.trim().replace(/^models\//, "");
}

export function getStoredApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveStoredApiKey(key: string): void {
  if (typeof window === "undefined") return;
  const trimmed = key.trim();
  if (!trimmed) {
    window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
}

export function clearStoredApiKey(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
}

export function getStoredModel(): string {
  if (typeof window === "undefined") return DEFAULT_GEMINI_MODEL;
  try {
    const raw = window.localStorage.getItem(GEMINI_MODEL_STORAGE_KEY) ?? "";
    return normalizeModelName(raw) || DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function saveStoredModel(model: string): void {
  if (typeof window === "undefined") return;
  const normalized = normalizeModelName(model);
  if (!normalized) {
    window.localStorage.removeItem(GEMINI_MODEL_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(GEMINI_MODEL_STORAGE_KEY, normalized);
}
