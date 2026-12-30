# Acestes Blog Cover Image Style Guide

All blog post covers on `tryacestes.com` follow one unified visual language so every article card, homepage preview, and social share card looks cohesive.

## Technical Spec

- **Location**: `website/public/blog/<article-slug>.jpg`
- **Dimensions**: `1200 x 675` (exact 16:9 widescreen)
- **Format & Quality**: JPEG quality `86` (target `40 KB` to `100 KB` per file)
- **Frontmatter fields** (set identically in both `en/<slug>.md` and `zh/<slug>.md`, with localized `coverAlt`):
  ```yaml
  coverImage: "/blog/<article-slug>.jpg"
  ogImage: "/blog/<article-slug>.jpg"
  coverAlt: "Concise descriptive alt text of the visual metaphor"
  ```

## Visual Language

- **Backdrop**: Deep matte charcoal (`#131315`) seamless studio floor and background with subtle overhead volumetric lighting and fine matte film grain.
- **Materials**: Precision-machined matte anodized black aluminum, brushed dark titanium, translucent smoked frosted glass, and clean satin-finished geometric forms.
- **Lighting**: Soft overhead studio rim light with crisp specular highlights on dark edges and a single controlled luminous accent glow.
- **Composition**: Centered or balanced two-part 3D architectural hardware photography aesthetic (Linear / Vercel / Apple studio render feel). Generous breathing room around the subject so crops stay clean at every screen width.
- **Strict Rules**:
  - **ZERO text, letters, numbers, UI labels, or watermarks** inside the artwork (ensures clean rendering in both English and Chinese and prevents AI text artifacts).
  - Never use bright white backgrounds, cartoon illustrations, generic neon cyberpunk clutter, or stock-photo hands/laptops.

## Category Accent Colors

Match the primary luminous accent in the render to the article's category (from `website/src/lib/blog.ts`):

| Category | Accent Hex | Visual Mood |
| --- | --- | --- |
| `guides` | `#7C3AED` / `#A78BFA` | Frosted violet glass glow and violet fiber conduits |
| `engineering` | `#307AF0` / `#38BDF8` | Crisp cobalt-blue precision reticles and glass layers |
| `security` | `#059669` / `#34D399` | Machined titanium vault rings with luminous emerald core |
| `workflows` | `#D97706` + multi-token palette | Satin 3D geometric tokens (`#7C3AED`, `#059669`, `#D97706`, `#E11D48`) with light trails |
| `comparisons` | `#E11D48` + `#7C3AED` | Balanced split composition bridged by a rose-to-violet luminous beam |

## Reusable Image-Generator Prompt Template

Use this template with Nano Banana (or any image generator) when creating covers for new blog posts:

```text
Generate a 16:9 widescreen editorial cover image.
Visual direction: Ultra-clean, minimalist 3D product-studio render on a deep matte charcoal (#131315) background with soft volumetric overhead studio lighting.
Subject: [DESCRIBE CONCRETE 3D ARCHITECTURAL METAPHOR USING ANODIZED MATTE-BLACK METAL, SMOKED FROSTED GLASS, AND ONE CATEGORY ACCENT COLOR].
Crisp specular edge highlights, subtle matte film grain, architectural minimalism in the style of Linear, Vercel, and Apple hardware studio photography.
Strict rules: ZERO text, ZERO letters, ZERO numbers, ZERO watermarks, ZERO UI gibberish.
```

After generating, resize to `1200x675` JPEG (quality 86) and save to `website/public/blog/<slug>.jpg`.
