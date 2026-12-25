import { INITIAL_STATE, type GinTiState } from "./types";

const STORAGE_KEY = "ginti_state_v1";

export function loadState(): GinTiState {
  if (typeof window === "undefined") return INITIAL_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<GinTiState>;
    return {
      ...INITIAL_STATE,
      ...parsed,
      profile: {
        ...INITIAL_STATE.profile,
        ...(parsed.profile ?? {}),
      },
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveState(state: GinTiState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota or private mode
  }
}

export function clearState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
