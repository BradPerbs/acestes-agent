"use client";

import type { RefObject } from "react";
import { useEffect, useRef } from "react";

/*
 * Living ASCII/hex cipher skyline adapted directly from Acestes Cloud's
 * login AuthCipherField. Rises organically from the bottom and flanks of
 * the closing CTA banner, clears a soft halo around `clearRef` so the
 * foreground copy stays crisp, idles at ~12 FPS, and ramps smoothly to
 * 60 FPS with damped cursor glow on pointer interaction.
 */

const CELL_W = 8;
const CELL_H = 14;
const FONT_PX = 10.5;
const IDLE_FPS = 12;
const HOVER_RADIUS = 165;
const HOVER_RADIUS_SQ = HOVER_RADIUS * HOVER_RADIUS;

const RAMP = [".", ":", "-", "=", "+", "*", "x", "X"];
const GLYPHS = "0123456789ABCDEF#%$&";

const CLEAR_X = 34;
const CLEAR_Y = 24;

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Skyline height fraction (0..1) at horizontal coordinate u (-1..1) and time t. */
function skyline(u: number, t: number): number {
  const arch = 0.48 + 0.34 * Math.min(1, u * u * 1.15);
  return (
    arch +
    0.15 * Math.sin(u * 2.5 + t * 0.32) +
    0.1 * Math.sin(u * 5.8 - t * 0.48) +
    0.05 * Math.sin(u * 12.6 + t * 0.85)
  );
}

interface CipherFieldProps {
  clearRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function CipherField({ clearRef, className = "" }: CipherFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let rect = { left: 0, top: 0, width: 0, height: 0 };
    let dpr = 1;
    let clearBox: { left: number; right: number; top: number; bottom: number } | null = null;
    let ink = "";
    let isDark = document.documentElement.classList.contains("dark");
    let inView = true;

    const targetPointer = { x: 0, y: 0, active: false };
    const smoothPointer = { x: 0, y: 0, strength: 0 };
    let hasSmoothPos = false;

    let frame = 0;
    let lastDraw = 0;
    let lastTick = performance.now();
    const born = performance.now();

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      const width = Math.round(box.width);
      const height = Math.round(box.height);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (width !== rect.width || height !== rect.height || nextDpr !== dpr) {
        dpr = nextDpr;
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
      }
      rect = { left: box.left, top: box.top, width, height };
      ink = getComputedStyle(canvas).color;
      isDark = document.documentElement.classList.contains("dark");

      const target = clearRef?.current?.getBoundingClientRect();
      clearBox =
        target && target.width > 0
          ? {
              left: target.left - box.left - CLEAR_X,
              right: target.right - box.left + CLEAR_X,
              top: target.top - box.top - CLEAR_Y,
              bottom: target.bottom - box.top + CLEAR_Y,
            }
          : null;
    };

    const draw = (now: number) => {
      const { width, height } = rect;
      if (width === 0 || height === 0) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const t = reducedMotion ? 0 : (now - born) / 1000;
      const bandHeight = Math.min(Math.max(height * 0.78, 240), height);
      const bandTop = height - bandHeight;
      const centre = width / 2;
      const invHalf = 1 / Math.max(1, centre);
      const baseInk = ink || getComputedStyle(canvas).color;
      const accentInk = isDark ? "#9d6bff" : "#6d28d9";
      const hoverOn = smoothPointer.strength > 0.008;
      const px = smoothPointer.x;
      const py = smoothPointer.y;
      const pStrength = smoothPointer.strength;

      ctx.font = `${FONT_PX}px "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.textBaseline = "top";

      const lastCol = Math.ceil(width / CELL_W);
      const firstRow = Math.max(0, Math.floor(bandTop / CELL_H));
      const lastRow = Math.ceil(height / CELL_H);

      const accentDraws: Array<{ glyph: string; x: number; y: number; alpha: number }> = [];
      ctx.fillStyle = baseInk;

      for (let row = firstRow; row <= lastRow; row += 1) {
        const y = row * CELL_H;
        const cy = y + CELL_H * 0.5;
        const v = (cy - bandTop) / bandHeight;
        if (v < 0 || v > 1) continue;

        const dyPointer = hoverOn ? cy - py : 9999;
        const rowNearPointer = hoverOn && Math.abs(dyPointer) < HOVER_RADIUS;

        for (let col = 0; col <= lastCol; col += 1) {
          const x = col * CELL_W;
          const cx = x + CELL_W * 0.5;

          let clearFade = 1;
          if (clearBox) {
            const dx = cx < clearBox.left ? clearBox.left - cx : cx > clearBox.right ? cx - clearBox.right : 0;
            const dy = cy < clearBox.top ? clearBox.top - cy : cy > clearBox.bottom ? cy - clearBox.bottom : 0;
            if (dx === 0 && dy === 0) continue;
            if (dx < 52 && dy < 52) {
              const dist = Math.hypot(dx, dy);
              if (dist < 52) clearFade = dist / 52;
            }
          }

          const u = (cx - centre) * invHalf;
          const edgeDist = 1 - Math.abs(u);
          if (edgeDist <= 0) continue;
          const edgeFade = edgeDist < 0.06 ? edgeDist / 0.06 : 1;

          let boost = 0;
          if (rowNearPointer) {
            const dxPointer = cx - px;
            if (Math.abs(dxPointer) < HOVER_RADIUS) {
              const dSq = dxPointer * dxPointer + dyPointer * dyPointer;
              if (dSq < HOVER_RADIUS_SQ) {
                const falloff = 1 - Math.sqrt(dSq) / HOVER_RADIUS;
                boost = falloff * falloff * 0.36 * pStrength;
              }
            }
          }

          const lit = Math.min(0.98, skyline(u, t) + boost * 0.55);
          const depth = (lit - (1 - v)) / Math.max(0.05, lit);
          if (depth <= 0) continue;

          const density = Math.min(0.86, depth ** 0.62 * clearFade * edgeFade + boost * 0.42);
          if (density <= 0.04) continue;

          const pace = 0.32 + hash(col, row, 7) * 1.15;
          const turn = Math.floor(t * pace + hash(col, row, 3) * 10);
          const roll = hash(col, row, turn);
          if (roll > Math.min(0.95, density * 1.15)) continue;

          const isCipherGlyph =
            density > 0.42 && hash(col, row, turn + 101) < (boost > 0.06 ? 0.18 : 0.08);
          let glyph: string;
          if (isCipherGlyph) {
            glyph = GLYPHS[Math.floor(hash(col, row, turn + 202) * GLYPHS.length)];
          } else {
            const index = Math.floor(density * RAMP.length + (hash(col, row, turn + 303) - 0.5) * 4.5);
            glyph = RAMP[Math.max(0, Math.min(RAMP.length - 1, index))];
          }

          const isVioletAccent =
            (isCipherGlyph && hash(col, row, turn + 404) < 0.58) ||
            (boost > 0.08 && hash(col, row, turn + 505) < 0.48);

          if (isVioletAccent) {
            accentDraws.push({
              glyph,
              x,
              y,
              alpha: Math.min(0.95, 0.44 + 0.48 * density + boost * 0.45),
            });
          } else {
            ctx.globalAlpha = Math.min(0.68, 0.18 + 0.44 * density + boost * 0.22);
            ctx.fillText(glyph, x, y);
          }
        }
      }

      if (accentDraws.length > 0) {
        ctx.fillStyle = accentInk;
        for (let i = 0; i < accentDraws.length; i += 1) {
          const item = accentDraws[i];
          ctx.globalAlpha = item.alpha;
          ctx.fillText(item.glyph, item.x, item.y);
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      frame = 0;
      if (reducedMotion || document.hidden || !inView) return;
      frame = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
      lastTick = now;

      const posLerp = 1 - Math.exp(-18 * dt);
      const strengthLerp = 1 - Math.exp(-(targetPointer.active ? 14 : 6) * dt);
      const targetStrength = targetPointer.active ? 1 : 0;

      if (targetPointer.active) {
        if (!hasSmoothPos) {
          smoothPointer.x = targetPointer.x;
          smoothPointer.y = targetPointer.y;
          hasSmoothPos = true;
        } else {
          smoothPointer.x += (targetPointer.x - smoothPointer.x) * posLerp;
          smoothPointer.y += (targetPointer.y - smoothPointer.y) * posLerp;
        }
      }
      smoothPointer.strength += (targetStrength - smoothPointer.strength) * strengthLerp;
      if (!targetPointer.active && smoothPointer.strength < 0.005) {
        smoothPointer.strength = 0;
        hasSmoothPos = false;
      }

      const interactive = targetPointer.active || smoothPointer.strength > 0.005;
      if (!interactive && now - lastDraw < 1000 / IDLE_FPS) return;

      lastDraw = now;
      draw(now);
    };

    const start = () => {
      if (!frame && !reducedMotion && !document.hidden && inView) {
        lastTick = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    const stop = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      measure();
      draw(performance.now());
    });
    resizeObserver.observe(canvas);
    if (clearRef?.current) resizeObserver.observe(clearRef.current);

    const viewObserver = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        if (inView) {
          measure();
          draw(performance.now());
          start();
        } else {
          stop();
        }
      },
      { rootMargin: "120px" },
    );
    viewObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      measure();
      draw(performance.now());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });

    const onVisibility = () => {
      stop();
      measure();
      draw(performance.now());
      start();
    };

    const parent = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      rect.left = box.left;
      rect.top = box.top;
      targetPointer.x = e.clientX - box.left;
      targetPointer.y = e.clientY - box.top;
      targetPointer.active = true;
    };
    const onPointerLeave = () => {
      targetPointer.active = false;
    };

    measure();
    draw(performance.now());
    start();

    document.addEventListener("visibilitychange", onVisibility);
    parent?.addEventListener("pointermove", onPointerMove, { passive: true });
    parent?.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      stop();
      resizeObserver.disconnect();
      viewObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      parent?.removeEventListener("pointermove", onPointerMove);
      parent?.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [clearRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
