import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

/**
 * Also emit `/sitemap.xml` alongside Astro's `/sitemap-index.xml` and `/sitemap-0.xml`
 * so crawlers, Search Console, and direct checks on `https://tryacestes.com/sitemap.xml`
 * receive the full `<urlset>` with 200 OK instead of a 404.
 */
function sitemapXmlAlias() {
  return {
    name: "acestes-sitemap-xml-alias",
    hooks: {
      "astro:build:done"({ dir }) {
        const outDir = fileURLToPath(dir);
        const primary = path.join(outDir, "sitemap-0.xml");
        const fallback = path.join(outDir, "sitemap-index.xml");
        const target = path.join(outDir, "sitemap.xml");
        if (fs.existsSync(primary)) {
          fs.copyFileSync(primary, target);
        } else if (fs.existsSync(fallback)) {
          fs.copyFileSync(fallback, target);
        }
      },
    },
  };
}

const REPO = "https://github.com/BradPerbs/acestes-agent";
const REPO_API = "https://api.github.com/repos/BradPerbs/acestes-agent";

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

/**
 * Reads the repository star count from GitHub at build time so the header
 * renders the count immediately without waiting for a client fetch.
 */
async function latestStars() {
  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "acestes-website",
    };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch(REPO_API, { headers });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.stargazers_count === "number") return data.stargazers_count;
    }
  } catch {
    // Fall through to HTML lookup below.
  }

  try {
    const html = await (await fetch(REPO, { headers: { "User-Agent": "acestes-website" } })).text();
    const match = html.match(/"stargazerCount":(\d+)/);
    if (match) return Number(match[1]);
  } catch {
    // Fall through to offline fallback below.
  }

  return 77;
}

const [release, stars] = await Promise.all([latestRelease(), latestStars()]);
console.log(`Acestes latest release: v${release.version} (${release.released || "date unknown"}), stars: ${stars}`);

const siteUrl = (process.env.PUBLIC_SITE_URL || "https://tryacestes.com").replace(/\/$/, "");

export default defineConfig({
  site: siteUrl,
  output: "static",
  // Keep Cloudflare Pages output directory as `out/` so existing deploys work unchanged.
  outDir: "./out",
  trailingSlash: "never",
  markdown: {
    shikiConfig: {
      theme: "github-dark-default",
      wrap: false,
    },
  },
  integrations: [
    react(),
    sitemap({
      filter(page) {
        return (
          !page.endsWith("/404") &&
          !page.endsWith("/rss.xml") &&
          !page.includes("/blog/tag/") &&
          !page.includes("/api/")
        );
      },
      serialize(item) {
        const u = new URL(item.url);
        let pathname = u.pathname;
        if (pathname.length > 1 && pathname.endsWith("/")) {
          pathname = pathname.slice(0, -1);
        }
        if (pathname === "/404") return item;
        const enPath =
          pathname === "/zh" ? "/" : pathname.startsWith("/zh/") ? pathname.slice(3) : pathname;
        const zhPath = enPath === "/" ? "/zh" : `/zh${enPath}`;
        const enUrl = enPath === "/" ? `${siteUrl}/` : `${siteUrl}${enPath}`;
        const zhUrl = `${siteUrl}${zhPath}`;
        return {
          ...item,
          links: [
            { lang: "en", url: enUrl },
            { lang: "zh-Hans", url: zhUrl },
            { lang: "zh-CN", url: zhUrl },
            { lang: "x-default", url: enUrl },
          ],
        };
      },
    }),
    sitemapXmlAlias(),
  ],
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
      __GITHUB_STARS__: JSON.stringify(stars),
      __SITE_URL__: JSON.stringify(siteUrl),
    },
  },
});
