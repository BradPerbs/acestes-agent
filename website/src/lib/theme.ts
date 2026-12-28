import { useSyncExternalStore } from "react";

export type ThemeChoice = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

const STORAGE_KEY = "theme";
const EVENT_NAME = "acestes-theme-change";
const WAVE_DURATION_MS = 650;
const WAVE_EASING = "cubic-bezier(0.32, 0.08, 0.2, 1)";

export type ThemeOrigin =
  | HTMLElement
  | { x: number; y: number }
  | { currentTarget?: EventTarget | null; clientX?: number; clientY?: number }
  | null
  | undefined;

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
};

let activeWaveId = 0;

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function getThemeChoice(): ThemeChoice {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // ignore storage errors
  }
  return "dark";
}

export function resolveTheme(choice: ThemeChoice = getThemeChoice()): ResolvedTheme {
  if (choice === "system") return getSystemTheme();
  return choice;
}

export function applyTheme(choice: ThemeChoice) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(choice);
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

function subscribe(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  const onChange = () => cb();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      applyTheme(getThemeChoice());
      cb();
    }
  };
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onStorage);
  mq.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onStorage);
    mq.removeEventListener("change", onChange);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore<ThemeChoice>(subscribe, getThemeChoice, () => "dark");
  const resolvedTheme = useSyncExternalStore<ResolvedTheme>(
    subscribe,
    () => resolveTheme(getThemeChoice()),
    () => "dark",
  );
  return {
    theme,
    resolvedTheme,
    setTheme: applyTheme,
  };
}
