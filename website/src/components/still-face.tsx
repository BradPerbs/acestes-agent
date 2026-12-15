"use client";

import { useEffect, useRef, useState } from "react";
import { REST, drawFace, whenFaceReady, type FinishId, type ShapeId } from "@/lib/face/renderer";
import { FaceGlyph } from "./brand";

/**
 * An agent's 3D colored face at rest, for tabs, list rows, and pickers.
 * Falls back cleanly to a tinted SVG glyph if WebGL2 is unavailable.
 */
export function StillFace({
  shape = "squircle",
  finish = "satin",
  size = 16,
  from,
  to,
  mono = false,
  className = "",
}: {
  shape?: ShapeId;
  finish?: FinishId;
  size?: number;
  from: string;
  to?: string;
  mono?: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    let current = true;
    whenFaceReady().then((ok) => {
      const node = canvas.current;
      if (!current || !ok || !node) return;
      const host = node.parentElement;
      if (host && host.offsetWidth === 0 && host.offsetHeight === 0) return;
      const ratio = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
      node.width = Math.max(12, Math.round(size * ratio));
      node.height = Math.max(12, Math.round(size * ratio));
      const done = drawFace(node, {
        shape,
        finish,
        size,
        yaw: REST.yaw,
        pitch: REST.pitch,
        from,
        to,
        mono,
        line: from,
      });
      setDrawn(done);
    });
    return () => {
      current = false;
    };
  }, [shape, finish, size, from, to, mono]);

  return (
    <span
      aria-hidden="true"
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {!drawn && <FaceGlyph size={size} color={from} className="absolute inset-0" />}
      <canvas
        ref={canvas}
        className="absolute inset-0 max-w-none"
        style={{ width: size, height: size, visibility: drawn ? "visible" : "hidden" }}
      />
    </span>
  );
}
