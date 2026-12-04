import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wordmark = await readFile(join(root, "public", "brand", "wordmark.png"));

const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="bg" cx="30%" cy="115%" r="90%">
      <stop offset="0%" stop-color="#4c1d95"/>
      <stop offset="45%" stop-color="#140826"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
    <linearGradient id="blk1" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#2a1259"/>
      <stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>
    <linearGradient id="blk2" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0%" stop-color="#2a1259"/>
      <stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g stroke="#241c33" stroke-width="1">
    <line x1="660" y1="0" x2="660" y2="630"/><line x1="750" y1="0" x2="750" y2="630"/>
    <line x1="840" y1="0" x2="840" y2="630"/><line x1="930" y1="0" x2="930" y2="630"/>
    <line x1="1020" y1="0" x2="1020" y2="630"/><line x1="1110" y1="0" x2="1110" y2="630"/>
    <line x1="660" y1="90" x2="1200" y2="90"/><line x1="660" y1="180" x2="1200" y2="180"/>
    <line x1="660" y1="270" x2="1200" y2="270"/><line x1="660" y1="360" x2="1200" y2="360"/>
    <line x1="660" y1="450" x2="1200" y2="450"/><line x1="660" y1="540" x2="1200" y2="540"/>
  </g>
  <rect x="1120" y="10" width="70" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="940" y="100" width="70" height="70" rx="6" fill="url(#blk2)"/>
  <rect x="1030" y="100" width="160" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="1030" y="190" width="70" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="1120" y="190" width="70" height="70" rx="6" fill="url(#blk2)"/>
  <rect x="1030" y="280" width="160" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="940" y="370" width="70" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="1030" y="370" width="160" height="70" rx="6" fill="url(#blk2)"/>
  <rect x="850" y="460" width="70" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="940" y="460" width="250" height="70" rx="6" fill="url(#blk1)"/>
  <rect x="1030" y="550" width="160" height="70" rx="6" fill="url(#blk2)"/>
  <text x="72" y="248" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="56" font-weight="600" fill="#f7f5fc" letter-spacing="-1.5">Every server.</text>
  <text x="72" y="312" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="56" font-weight="600" fill="#f7f5fc" letter-spacing="-1.5">Every screen.</text>
  <text x="72" y="376" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="56" font-weight="600" fill="#c4a5ff" letter-spacing="-1.5">One agent on guard.</text>
  <text x="72" y="464" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="24" fill="#a1a1aa">Free on Desktop (Windows, macOS, Linux)</text>
  <text x="72" y="502" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="24" fill="#c4a5ff">Acestes Cloud · Coming soon</text>
  <text x="72" y="564" font-family="Consolas, monospace" font-size="18" fill="#71717a">tryacestes.com</text>
</svg>`;

const wm = await sharp(wordmark).resize(210, 54, { fit: "contain" }).toBuffer();

await sharp(Buffer.from(svg))
  .composite([{ input: wm, left: 72, top: 68 }])
  .png()
  .toFile(join(root, "public", "og-image.png"));

console.log("Generated public/og-image.png (1200x630)");
