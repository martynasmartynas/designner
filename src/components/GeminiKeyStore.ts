"use client";

const STORAGE_KEY = "designner_gemini_api_key";

export function getSessionGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setSessionGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.sessionStorage.setItem(STORAGE_KEY, trimmed);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
    window.dispatchEvent(new Event("designner:gemini-key-updated"));
  } catch {
    // ignore storage restriction
  }
}

export function buildApiHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extra || {}),
  };
  const key = getSessionGeminiKey();
  if (key) {
    headers["x-gemini-key"] = key;
  }
  return headers;
}
