"use client";

/**
 * The site's background music, played with the Web Audio API.
 *
 *   "Processor Pulses", dark pulsing electronic: its intro once, then 48 bars
 *   looped on the beat; loudest over the hero and quieter further down the page.
 *
 * On by default, like the dark theme: the visitor can turn it off, and that
 * is remembered. Browsers let a page make sound only once someone has
 * clicked, tapped or pressed a key on it, so that first gesture is what
 * starts it. The file loads only then, and nothing plays while the tab is
 * hidden.
 *
 * The music is under the Pixabay Content License; details are in
 * public/sounds/CREDITS.md.
 */

const KEY = "acestes-sound";

/**
 * The music: the intro plays once, then 48 bars (115.2 s at 100 BPM) loop,
 * the last of them blended into the bar before the loop starts, so the wrap
 * sounds like the track going on. Times are in the file.
 */
const MUSIC = "music.mp3";
const MUSIC_LOOP = { start: 28.805, end: 144.0049 };
/** How loud the music is over the hero, and how much of that it keeps further down. */
const MUSIC_GAIN = 0.36;
const MUSIC_BELOW = 0.4;

const url = (file: string) => `/sounds/${file}`;

let ctx: AudioContext | null = null;
let master: GainNode;
let bed: GainNode;
let enabled = true;
let musicBuffer: AudioBuffer | null = null;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((l) => l());

/* ------------------------------------------------------------------ */
/* The graph                                                           */
/* ------------------------------------------------------------------ */

async function loadMusic() {
  if (!ctx || musicBuffer) return;
  try {
    const res = await fetch(url(MUSIC));
    if (!res.ok) return;
    musicBuffer = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    // If the track fails to load, stay quiet.
  }
}

function build() {
  if (ctx) return ctx;
  const AC =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const c = new AC();
  ctx = c;

  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.connect(c.destination);

  master = c.createGain();
  master.gain.value = 0;
  master.connect(comp);

  bed = c.createGain();
  bed.gain.value = 0;
  bed.connect(master);

  void loadMusic().then(startMusic);

  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (enabled) void ctx.resume();
  });
  window.addEventListener("scroll", level, { passive: true });
  return c;
}

/** From the top of the track, intro and all, fading in as the bed comes up. */
function startMusic() {
  if (!ctx || !musicBuffer) return;
  const src = ctx.createBufferSource();
  src.buffer = musicBuffer;
  src.loop = true;
  src.loopStart = MUSIC_LOOP.start;
  src.loopEnd = Math.min(MUSIC_LOOP.end, musicBuffer.duration);
  src.connect(bed);
  src.start(0, 0);
  level();
}

/** Full over the hero, a little under half of that from a screen further down. */
function level() {
  if (!ctx || !bed) return;
  const hero = Math.max(0, 1 - window.scrollY / Math.max(1, window.innerHeight));
  const target = enabled ? MUSIC_GAIN * (MUSIC_BELOW + (1 - MUSIC_BELOW) * hero) : 0;
  bed.gain.setTargetAtTime(target, ctx.currentTime, 0.6);
}

/* ------------------------------------------------------------------ */
/* On and off                                                          */
/* ------------------------------------------------------------------ */

function setEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode: it just won't be remembered.
  }
  notify();
  if (on) {
    const c = build();
    if (!c) return;
    void c.resume().then(() => {
      master.gain.cancelScheduledValues(c.currentTime);
      master.gain.setTargetAtTime(1, c.currentTime, 0.2);
      level();
    });
  } else if (ctx) {
    const c = ctx;
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setTargetAtTime(0, c.currentTime, 0.12);
    setTimeout(() => {
      if (!enabled) void c.suspend();
    }, 700);
  }
}

export const sound = {
  get enabled() {
    return enabled;
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  toggle() {
    setEnabled(!enabled);
  },
};

/* ------------------------------------------------------------------ */
/* On every page: the remembered choice and the first gesture          */
/* ------------------------------------------------------------------ */

const GESTURES = ["pointerdown", "pointerup", "keydown", "touchend"] as const;

if (typeof window !== "undefined") {
  try {
    enabled = localStorage.getItem(KEY) !== "off";
  } catch {
    // No storage: on, as by default.
  }

  // On by default, but a browser only allows audio after a gesture: the
  // first click, tap or key anywhere starts it. A press on the switch itself
  // is left to the switch, which may be turning it off.
  const wake = (e: Event) => {
    if ((e.target as Element | null)?.closest?.("[data-sound-skip]")) return;
    if (enabled && !(ctx && ctx.state === "running")) setEnabled(true);
    if (ctx?.state === "running" || !enabled) GESTURES.forEach((g) => window.removeEventListener(g, wake, true));
  };
  GESTURES.forEach((g) => window.addEventListener(g, wake, true));
}
