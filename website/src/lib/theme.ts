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

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function resolveOrigin(origin: ThemeOrigin): {
  x: number;
  y: number;
  button: HTMLElement | null;
} {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (origin instanceof HTMLElement) {
    const rect = origin.getBoundingClientRect();
    return {
      x: clamp(rect.left + rect.width / 2, 0, vw),
      y: clamp(rect.top + rect.height / 2, 0, vh),
      button: origin,
    };
  }

  if (origin && typeof origin === "object") {
    if ("currentTarget" in origin && origin.currentTarget instanceof HTMLElement) {
      const rect = origin.currentTarget.getBoundingClientRect();
      return {
        x: clamp(rect.left + rect.width / 2, 0, vw),
        y: clamp(rect.top + rect.height / 2, 0, vh),
        button: origin.currentTarget,
      };
    }
    if (
      "x" in origin &&
      "y" in origin &&
      typeof origin.x === "number" &&
      typeof origin.y === "number"
    ) {
      return {
        x: clamp(origin.x, 0, vw),
        y: clamp(origin.y, 0, vh),
        button: null,
      };
    }
    if (
      "clientX" in origin &&
      "clientY" in origin &&
      typeof origin.clientX === "number" &&
      typeof origin.clientY === "number" &&
      (origin.clientX !== 0 || origin.clientY !== 0)
    ) {
      return {
        x: clamp(origin.clientX, 0, vw),
        y: clamp(origin.clientY, 0, vh),
        button: null,
      };
    }
  }

  return { x: vw / 2, y: vh / 2, button: null };
}

function triggerIconPop(button: HTMLElement) {
  const icons = button.querySelectorAll<HTMLElement>("[data-theme-icon]");
  icons.forEach((el) => {
    el.classList.remove("theme-icon-pop");
    // Force reflow so rapid clicks replay the icon settle cleanly
    void el.offsetWidth;
    el.classList.add("theme-icon-pop");
    el.addEventListener("animationend", () => el.classList.remove("theme-icon-pop"), {
      once: true,
    });
  });
}

function runFallbackWave(
  choice: ThemeChoice,
  nextResolved: ResolvedTheme,
  x: number,
  y: number,
  endRadius: number,
  button: HTMLElement | null,
) {
  const wash = document.createElement("div");
  wash.className = "theme-wave-fallback";
  wash.setAttribute("aria-hidden", "true");
  wash.style.background = nextResolved === "dark" ? "#131315" : "#f3f4f6";
  document.body.appendChild(wash);

  const expand = wash.animate(
    [
      { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 0.92 },
      { clipPath: `circle(${endRadius}px at ${x}px ${y}px)`, opacity: 0.92 },
    ],
    { duration: 360, easing: WAVE_EASING, fill: "forwards" },
  );

  expand.onfinish = () => {
    applyTheme(choice);
    if (button) triggerIconPop(button);
    const fade = wash.animate([{ opacity: 0.92 }, { opacity: 0 }], {
      duration: 240,
      easing: "ease-out",
      fill: "forwards",
    });
    fade.onfinish = () => wash.remove();
  };
}

/**
 * Switch theme with a circular wave radiating from the clicked button.
 * Uses the View Transitions API when available, with a graceful fallback and
 * respects prefers-reduced-motion.
 */
export function transitionTheme(choice: ThemeChoice, origin?: ThemeOrigin) {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const root = document.documentElement;
  const currentResolved: ResolvedTheme = root.classList.contains("dark") ? "dark" : "light";
  const nextResolved = resolveTheme(choice);

  if (currentResolved === nextResolved) {
    applyTheme(choice);
    return;
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyTheme(choice);
    return;
  }

  const { x, y, button } = resolveOrigin(origin);
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };

  if (typeof doc.startViewTransition === "function") {
    const waveId = ++activeWaveId;
    root.classList.add("theme-wave");

    let transition: ViewTransitionLike;
    try {
      transition = doc.startViewTransition(() => {
        applyTheme(choice);
        if (button) triggerIconPop(button);
      });
    } catch {
      if (activeWaveId === waveId) root.classList.remove("theme-wave");
      applyTheme(choice);
      return;
    }

    transition.ready
      .then(() => {
        if (activeWaveId !== waveId) return;
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: WAVE_DURATION_MS,
            easing: WAVE_EASING,
            fill: "both",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        // Ignored when a rapid subsequent click supersedes this transition
      });

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeWaveId === waveId) {
          root.classList.remove("theme-wave");
        }
      });
    return;
  }

  runFallbackWave(choice, nextResolved, x, y, endRadius, button);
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
    setTheme: transitionTheme,
  };
}
