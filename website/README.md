# Acestes Website

Marketing website for **Acestes Agent** (Desktop and Acestes Cloud), built with **Astro 5**, **Tailwind CSS 4**, **GSAP 3**, and **React islands** for the live interactive app replicas and WebGL2 3D faces.

## Stack

- **Astro 5** static output (`outDir: "./out"` for Cloudflare Pages)
- **Tailwind CSS 4** (`@tailwindcss/vite`)
- **GSAP 3** (ScrollTrigger, SplitText, TextPlugin, DrawSVGPlugin)
- **React 19 islands** hydrated lazily (`client:visible` / `client:load`) for interactive replicas and WebGL2 3D faces
- **SEO**: Multi-page static routes (`/`, `/cloud`, `/desktop`, `/security`), JSON-LD structured data (`Organization`, `WebSite`, `SoftwareApplication`, `FAQPage`, `BreadcrumbList`), `@astrojs/sitemap`, `robots.txt`, and static 1200x630 `public/og-image.png`.

## Commands

```bash
npm run dev        # sync 3D face renderer + Astro dev server
npm run typecheck  # astro check
npm run build      # sync 3D face renderer + static build into out/
npm run preview    # preview built static site
```
