import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

const REPO = "https://github.com/BradPerbs/acestes-agent";

/**
 * Reads the latest Acestes release tag and date from GitHub at build time
 * without hitting the rate-limited REST API.
 */
async function latestRelease() {
  try {
    const res = await fetch(`${REPO}/releases/latest`, { redirect: "manual" });
    const tag = res.headers.get("location")?.match(/\/releases\/tag\/(v?[^/?#]+)/)?.[1];
    if (!tag) return { version: "3.4.0", released: "2026-12-04" };

    const feed = await (await fetch(`${REPO}/releases.atom`)).text();
    const entry = feed.split("<entry>").find((e) => e.includes(`/releases/tag/${tag}"`));
    const released = entry?.match(/<updated>(\d{4}-\d{2}-\d{2})/)?.[1] ?? "";

    return { version: tag.replace(/^v/, ""), released };
  } catch {
    return { version: "3.4.0", released: "2026-12-04" };
  }
}

const release = await latestRelease();
console.log(`Acestes latest release: v${release.version} (${release.released || "date unknown"})`);

const siteUrl = (process.env.PUBLIC_SITE_URL || "https://tryacestes.com").replace(/\/$/, "");

export default defineConfig({
  site: siteUrl,
  output: "static",
  // Keep Cloudflare Pages output directory as `out/` so existing deploys work unchanged.
  outDir: "./out",
  trailingSlash: "never",
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
    // Prevent Vite from walking up into the parent Electron repo's Tailwind v3 postcss.config.js.
    css: {
      postcss: {
        plugins: [],
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify(release.version),
      __APP_RELEASED__: JSON.stringify(release.released),
      __SITE_URL__: JSON.stringify(siteUrl),
    },
  },
});
