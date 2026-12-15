"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { REST, drawFace, whenFaceReady, type FinishId, type ShapeId } from "@/lib/face/renderer";
import { FaceGlyph } from "./brand";

/*
 * The app's own 3D colored abstract face, drawn live by its WebGL2 studio PBR
 * SDF renderer. Tracks the pointer, animates organic idle expressions (blinks,
 * winks, curious tilts, happy smiles), and reacts playfully when clicked.
 */

const LOOK = { yaw: 28, pitch: 15, level: 3, reachX: 380, reachY: 300 };
const SWAY = { yaw: 2.6, pitch: 1.3 };
const LAG = 0.20;
const GROW = 1.12;

const CLICK_REACTIONS = ["winkR", "happy", "curious", "twirl", "winkL"] as const;
const IDLE_MOODS = ["winkR", "winkL", "curiousL", "curiousR", "happy"] as const;

function smoothWindow(t: number, total: number, edge = 0.2) {
  const u = Math.max(0, Math.min(1, t / total));
  const s = Math.min(Math.min(1, u / edge), Math.min(1, (1 - u) / edge));
  return s * s * (3 - 2 * s);
}

const pointer = { x: 0, y: 0, inside: false };
let followers = 0;
const onMove = (e: PointerEvent) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.inside = true;
};
const onLeave = () => {
  pointer.inside = false;
};
function followPointer() {
  if (followers++ === 0) {
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
  }
  return () => {
    if (--followers === 0) {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    }
  };
}

const noop = () => () => {};

export function LiveFace({
  shape = "squircle",
  finish = "satin",
  size = 96,
  from,
  to,
  deep,
  eye,
  delay = 0,
  className = "",
}: {
  shape?: ShapeId;
  finish?: FinishId;
  size?: number;
  from: string;
  to?: string;
  deep?: string;
  eye?: string;
  delay?: number;
  className?: string;
}) {
  const wrap = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reactionRef = useRef<{ kind: (typeof CLICK_REACTIONS)[number]; start: number; duration: number } | null>(null);
  const hoveredRef = useRef(false);
  const clickIndexRef = useRef(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const ratio = useSyncExternalStore(
    noop,
    () => Math.min(2, window.devicePixelRatio || 1),
    () => 1,
  );

  const triggerClick = () => {
    const kind = CLICK_REACTIONS[clickIndexRef.current % CLICK_REACTIONS.length];
    clickIndexRef.current += 1;
    reactionRef.current = {
      kind,
      start: performance.now(),
      duration: kind === "twirl" ? 920 : kind === "curious" ? 1350 : 1050,
    };
  };

  useEffect(() => {
    let current = true;
    whenFaceReady().then((ok) => {
      if (!current) return;
      setStatus(ok ? "ready" : "failed");
    });
    return () => {
      current = false;
    };
  }, []);

  const canvasSize = size * GROW;
  const pixels = Math.max(12, Math.round(canvasSize * ratio));

  useEffect(() => {
    const node = canvas.current;
    const box = wrap.current;
    if (status !== "ready" || !node || !box) return;
    if (box.offsetWidth === 0 && box.offsetHeight === 0) return;

    const view = {
      yaw: REST.yaw,
      pitch: REST.pitch,
      roll: 0,
      gazeX: 0.012,
      gazeY: 0,
      blinkL: 0,
      blinkR: 0,
      happy: 0,
      curiosity: 0,
      smile: 0,
      squish: 0,
      spinYaw: 0,
    };

    const draw = () =>
      drawFace(node, {
        shape,
        finish,
        size,
        yaw: view.yaw + view.spinYaw,
        pitch: view.pitch,
        roll: view.roll,
        gazeX: view.gazeX,
        gazeY: view.gazeY,
        blinkL: view.blinkL,
        blinkR: view.blinkR,
        happy: view.happy,
        curiosity: view.curiosity,
        smile: view.smile,
        squish: view.squish,
        from,
        to,
        deep,
        eye,
      });

    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw();
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("@/lib/gsap").then(({ gsap }) => {
      if (cancelled) return;
      view.yaw = -LOOK.yaw;
      view.pitch = LOOK.level + LOOK.pitch * 0.7;
      draw();
      let following = false;
      let intro: { kill: () => void } | null = null;

    let nextBlink = performance.now() + 2000 + Math.random() * 2600;
    let blinkStart = -1;
    const BLINK_MS = 180;

    let nextMood = performance.now() + 4500 + Math.random() * 4500;
    let idleMood: { kind: (typeof IDLE_MOODS)[number]; start: number; duration: number } | null = null;

    const tick = (time: number, delta: number) => {
      const now = performance.now();
      const dt = Math.min(0.1, delta / 1000);

      let react = reactionRef.current;
      if (react && now - react.start >= react.duration) {
        reactionRef.current = null;
        react = null;
      }

      if (!react && !idleMood && following && now >= nextMood) {
        const kind = IDLE_MOODS[Math.floor(Math.random() * IDLE_MOODS.length)];
        idleMood = {
          kind,
          start: now,
          duration: kind.startsWith("wink") ? 760 : kind === "happy" ? 1250 : 1700,
        };
      }
      if (idleMood && (react || now - idleMood.start >= idleMood.duration)) {
        idleMood = null;
        nextMood = now + 5000 + Math.random() * 5000;
      }

      let blinkBase = 0;
      if (!react && !idleMood) {
        if (blinkStart < 0 && now >= nextBlink) blinkStart = now;
        if (blinkStart >= 0) {
          const elapsed = now - blinkStart;
          if (elapsed >= BLINK_MS) {
            blinkStart = -1;
            const quick = Math.random() < 0.18;
            nextBlink = now + (quick ? 220 : 2800 + Math.random() * 3200);
          } else {
            blinkBase = Math.sin((elapsed / BLINK_MS) * Math.PI);
          }
        }
      }

      let targetYaw = REST.yaw;
      let targetPitch = REST.pitch;
      let targetRoll = 0;
      let targetGazeX = 0.012;
      let targetGazeY = 0;
      let targetHappy = hoveredRef.current ? 0.25 : 0;
      let targetCuriosity = 0;
      let targetSmile = hoveredRef.current ? 0.35 : 0;
      let targetSquish = 0;
      let blinkL = blinkBase;
      let blinkR = blinkBase;
      let spinYaw = 0;

      if (following && pointer.inside) {
        const r = box.getBoundingClientRect();
        const nx = Math.tanh((pointer.x - (r.left + r.width / 2)) / LOOK.reachX);
        const ny = Math.tanh((pointer.y - (r.top + r.height / 2)) / LOOK.reachY);
        targetYaw = LOOK.yaw * nx;
        targetPitch = LOOK.level + LOOK.pitch * ny;
        targetGazeX = nx * 0.05;
        targetGazeY = -ny * 0.032;
      }

      if (idleMood) {
        const w = smoothWindow(now - idleMood.start, idleMood.duration, 0.24);
        if (idleMood.kind === "winkR") {
          blinkR = Math.max(blinkR, w);
          targetRoll += 6.5 * w;
          targetSmile = Math.max(targetSmile, 0.65 * w);
        } else if (idleMood.kind === "winkL") {
          blinkL = Math.max(blinkL, w);
          targetRoll -= 6.5 * w;
          targetSmile = Math.max(targetSmile, 0.65 * w);
        } else if (idleMood.kind === "curiousL") {
          targetCuriosity = 0.85 * w;
          targetRoll += 7.5 * w;
        } else if (idleMood.kind === "curiousR") {
          targetCuriosity = -0.85 * w;
          targetRoll -= 7.5 * w;
        } else if (idleMood.kind === "happy") {
          targetHappy = Math.max(targetHappy, 0.92 * w);
          targetSmile = Math.max(targetSmile, 0.72 * w);
          targetPitch -= 3 * w;
        }
      }

      if (react) {
        const elapsed = now - react.start;
        const u = Math.min(1, elapsed / react.duration);
        const w = smoothWindow(elapsed, react.duration, 0.16);
        const sT = elapsed / 1000;
        targetSquish = Math.exp(-sT * 9.5) * Math.sin(sT * 26.0) * 0.11;

        if (react.kind === "winkR") {
          blinkR = Math.max(blinkR, w);
          targetRoll = 9 * w;
          targetSmile = Math.max(targetSmile, 0.88 * w);
        } else if (react.kind === "winkL") {
          blinkL = Math.max(blinkL, w);
          targetRoll = -9 * w;
          targetSmile = Math.max(targetSmile, 0.88 * w);
        } else if (react.kind === "happy") {
          targetHappy = Math.max(targetHappy, 1.0 * w);
          targetSmile = Math.max(targetSmile, 0.92 * w);
          targetPitch -= 5 * w;
        } else if (react.kind === "curious") {
          targetCuriosity = 0.95 * w;
          targetRoll = -10 * w;
          targetYaw += 10 * w;
        } else if (react.kind === "twirl") {
          const ease = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
          spinYaw = ease * 360;
          targetHappy = Math.max(targetHappy, 0.85 * w);
          targetSmile = Math.max(targetSmile, 0.8 * w);
        }
      }

      if (following) {
        targetYaw += SWAY.yaw * Math.sin(time * 0.85);
        targetPitch += SWAY.pitch * Math.sin(time * 0.65 + 1.2);
        const k = 1 - Math.exp(-dt / LAG);
        const kFast = 1 - Math.exp(-dt / 0.08);
        view.yaw += (targetYaw - view.yaw) * k;
        view.pitch += (targetPitch - view.pitch) * k;
        view.roll += (targetRoll - view.roll) * k;
        view.gazeX += (targetGazeX - view.gazeX) * Math.min(1, k * 1.35);
        view.gazeY += (targetGazeY - view.gazeY) * Math.min(1, k * 1.35);
        view.happy += (targetHappy - view.happy) * kFast;
        view.curiosity += (targetCuriosity - view.curiosity) * kFast;
        view.smile += (targetSmile - view.smile) * kFast;
        view.squish += (targetSquish - view.squish) * Math.min(1, kFast * 1.5);
      }

      view.blinkL = blinkL;
      view.blinkR = blinkR;
      view.spinYaw = spinYaw;
      draw();
    };

    let ticking = false;
    const visible = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!intro) {
          intro = gsap.to(view, {
            yaw: REST.yaw,
            pitch: REST.pitch,
            duration: 1.5,
            delay,
            ease: "expo.out",
            onComplete: () => {
              following = true;
            },
          });
        }
        if (!ticking) {
          gsap.ticker.add(tick);
          ticking = true;
        }
      } else if (ticking) {
        gsap.ticker.remove(tick);
        ticking = false;
      }
    });
      visible.observe(box);
      const stopFollowing = followPointer();

      cleanup = () => {
        intro?.kill();
        gsap.ticker.remove(tick);
        visible.disconnect();
        stopFollowing();
      };
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [status, shape, finish, size, canvasSize, pixels, from, to, deep, eye, delay]);

  return (
    <span
      ref={wrap}
      aria-hidden="true"
      onClick={triggerClick}
      onPointerEnter={() => {
        hoveredRef.current = true;
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
      }}
      className={`relative inline-block shrink-0 cursor-pointer ${className}`}
      style={{ width: size, height: size }}
    >
      {status !== "ready" && <FaceGlyph size={size} color={from} className="absolute inset-0" />}
      <canvas
        ref={canvas}
        width={pixels}
        height={pixels}
        className="pointer-events-none absolute max-w-none"
        style={{
          width: canvasSize,
          height: canvasSize,
          left: (size - canvasSize) / 2,
          top: (size - canvasSize) / 2,
          visibility: status === "ready" ? "visible" : "hidden",
        }}
      />
    </span>
  );
}
