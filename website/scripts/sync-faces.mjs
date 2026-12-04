// Copies the app's 3D abstract face renderer into the site, so the faces on
// the page are the exact ones the app draws. The app is the source of truth;
// the copy is git-ignored and refreshed before every dev and build run.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = `export type ShapeId =
  | "squircle" | "orb" | "triangle" | "pebble" | "arch"
  | "hex" | "diamond" | "clover" | "spark" | "halo";
export type FinishId = "satin" | "gloss" | "glass";
export const SHAPE_IDS: ShapeId[];
export const FINISH_IDS: FinishId[];
export const REST: { yaw: number; pitch: number; roll: number };
export function whenFaceReady(): Promise<boolean>;
export function isFaceReady(): boolean;
export function drawFace(
  out: HTMLCanvasElement,
  options?: {
    shape?: ShapeId;
    finish?: FinishId;
    yaw?: number;
    pitch?: number;
    roll?: number;
    gazeX?: number;
    gazeY?: number;
    blinkL?: number;
    blinkR?: number;
    happy?: number;
    curiosity?: number;
    smile?: number;
    squish?: number;
    from?: string;
    to?: string;
    deep?: string | null;
    eye?: string | null;
    mono?: boolean;
    line?: string;
    size?: number;
  },
): boolean;
export function faceSnapshot(options?: {
  shape?: ShapeId;
  finish?: FinishId;
  from?: string;
  to?: string;
  deep?: string | null;
  eye?: string | null;
  mono?: boolean;
  size?: number;
  pixels?: number;
}): string | null;
`;

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, "..", "..", "src", "renderer", "components", "assistant", "face");
const to = join(here, "..", "src", "lib", "face");

if (!existsSync(join(from, "renderer.js"))) {
  if (existsSync(join(to, "renderer.js"))) {
    console.log("sync-faces: app sources not found, keeping the existing copy");
    process.exit(0);
  }
  console.error(`sync-faces: no face renderer at ${from}`);
  process.exit(1);
}

mkdirSync(to, { recursive: true });
cpSync(join(from, "renderer.js"), join(to, "renderer.js"));
writeFileSync(join(to, "renderer.d.ts"), TYPES);
console.log("sync-faces: renderer synced");
