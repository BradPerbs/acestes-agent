import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

export const BLOG_CATEGORY_IDS = [
  "guides",
  "engineering",
  "security",
  "workflows",
  "comparisons",
] as const;

const blog = defineCollection({
  loader: glob({ pattern: "{en,zh}/*.md", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    seoTitle: z.string().optional(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.enum(BLOG_CATEGORY_IDS),
    tags: z.array(z.string()).default([]),
    author: z.string().default("Acestes Team"),
    authorRole: z.string().default("Engineering"),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    ogImage: z.string().default("/og-image.png"),
    coverImage: z.string().optional(),
    coverAlt: z.string().optional(),
    keywords: z.array(z.string()).default([]),
    tldr: z.array(z.string()).default([]),
    faq: z
      .array(
        z.object({
          q: z.string(),
          a: z.string(),
        }),
      )
      .default([]),
    relatedSlugs: z.array(z.string()).default([]),
  }),
});

export const collections = { blog };
