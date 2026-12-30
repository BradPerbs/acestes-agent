import { getCollection, type CollectionEntry } from "astro:content";
import { htmlLangFor, localePath, type SiteLocale } from "./i18n";
import { site, siteUrl } from "./site";

export type BlogEntry = CollectionEntry<"blog">;
export type BlogCategoryId = BlogEntry["data"]["category"];

export interface BlogCategoryMeta {
  id: BlogCategoryId;
  accent: string;
  en: {
    name: string;
    short: string;
    description: string;
    seoTitle: string;
    seoDescription: string;
  };
  zh: {
    name: string;
    short: string;
    description: string;
    seoTitle: string;
    seoDescription: string;
  };
}

export const BLOG_CATEGORIES: readonly BlogCategoryMeta[] = [
  {
    id: "guides",
    accent: "#7C3AED",
    en: {
      name: "Guides",
      short: "Hands-on setup",
      description:
        "Step-by-step tutorials for setting up Grok bots, MCP connectors, Telegram pairing, and desktop automation.",
      seoTitle: "AI Agent Setup Guides & Tutorials | Acestes Blog",
      seoDescription:
        "Practical guides for running open source Grok bots, connecting MCP servers, and automating real machines with Acestes.",
    },
    zh: {
      name: "实战指南",
      short: "上手教程",
      description: "手把手教你配置开源 Grok 机器人、MCP 连接器、Telegram 配对与桌面自动化。",
      seoTitle: "AI 智能体配置指南与教程 | Acestes 博客",
      seoDescription: "深入实用的 Acestes 教程，覆盖开源 Grok 机器人部署、MCP 工具连接与真实电脑自动化。",
    },
  },
  {
    id: "engineering",
    accent: "#307AF0",
    en: {
      name: "Engineering",
      short: "Architecture",
      description:
        "Deep dives into how desktop computer use, accessibility trees, cloud sandboxes, and multi-model runtimes work under the hood.",
      seoTitle: "AI Agent Engineering & Architecture Deep Dives | Acestes Blog",
      seoDescription:
        "Technical architecture notes on computer use agents, accessibility trees, SSH runtimes, and hosted cloud computers.",
    },
    zh: {
      name: "工程架构",
      short: "底层原理",
      description: "深入解析桌面操控、无障碍控件树、云端电脑与多模型运行时的底层设计与实现细节。",
      seoTitle: "AI 智能体工程架构解析 | Acestes 博客",
      seoDescription: "探索桌面操控智能体、控件树与截图融合、SSH 运行时及云端电脑的技术架构。",
    },
  },
  {
    id: "security",
    accent: "#059669",
    en: {
      name: "Security",
      short: "Safe autonomy",
      description:
        "How to run autonomous AI agents on real laptops and production servers without exposing credentials or running unapproved commands.",
      seoTitle: "AI Agent Security Best Practices | Acestes Blog",
      seoDescription:
        "Learn how approval modes, command blocklists, and encrypted keychain references keep autonomous AI agents safe on real machines.",
    },
    zh: {
      name: "安全实践",
      short: "可控自治",
      description: "了解如何在真实电脑和生产服务器上安全运行 AI 智能体，做到密钥不泄露、高危命令零越权。",
      seoTitle: "AI 智能体安全实践 | Acestes 博客",
      seoDescription: "详解审批模式、高危命令拦截列表与加密密钥引用如何守护真实设备上的 AI 智能体。",
    },
  },
  {
    id: "workflows",
    accent: "#D97706",
    en: {
      name: "Workflows",
      short: "Playbooks",
      description:
        "Multi-agent group chats, shared tasks boards, scheduled routines, and overnight IT operations playbooks.",
      seoTitle: "AI Agent Workflows & Automation Playbooks | Acestes Blog",
      seoDescription:
        "Real-world multi-agent workflows: group chats, dependency-aware tasks boards, and 24/7 scheduled monitoring routines.",
    },
    zh: {
      name: "工作流",
      short: "协作剧本",
      description: "多机器人群聊协作、共享任务看板、定时巡检任务与全天候 IT 运维实战剧本。",
      seoTitle: "AI 智能体工作流与自动化剧本 | Acestes 博客",
      seoDescription: "真实落地的多机器人协作模式：群聊分工、任务看板依赖调度与 7x24 定时监控例程。",
    },
  },
  {
    id: "comparisons",
    accent: "#E11D48",
    en: {
      name: "Comparisons",
      short: "Trade-offs",
      description:
        "Clear, honest comparisons of desktop vs cloud runtimes, local vs hosted models, and modern AI agent platforms.",
      seoTitle: "AI Agent Comparisons & Runtime Trade-offs | Acestes Blog",
      seoDescription:
        "Honest technical comparisons between desktop AI agents, cloud computers, and open source personal bot platforms.",
    },
    zh: {
      name: "选型对比",
      short: "方案权衡",
      description: "客观拆解本地桌面端与云端电脑、本地模型与云端模型以及主流 AI 智能体平台的取舍。",
      seoTitle: "AI 智能体方案选型与对比 | Acestes 博客",
      seoDescription: "从架构、安全与成本维度客观对比桌面端 AI 智能体与云端电脑运行方案。",
    },
  },
] as const;

export const BLOG_CATEGORY_MAP: Record<BlogCategoryId, BlogCategoryMeta> = Object.fromEntries(
  BLOG_CATEGORIES.map((c) => [c.id, c]),
) as Record<BlogCategoryId, BlogCategoryMeta>;

export interface ReadingStats {
  words: number;
  minutes: number;
  isoDuration: string;
}

export interface EnrichedBlogPost {
  entry: BlogEntry;
  slug: string;
  locale: SiteLocale;
  href: string;
  categoryHref: string;
  reading: ReadingStats;
}

export function getPostLocale(entry: BlogEntry): SiteLocale {
  return entry.id.startsWith("zh/") ? "zh" : "en";
}

export function getPostSlug(entry: BlogEntry): string {
  return entry.id
    .replace(/^(en|zh)\//, "")
    .replace(/\.mdx?$/, "");
}

export function slugifyTag(tag: string): string {
  return tag
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function computeReadingStats(body: string | undefined, locale: SiteLocale): ReadingStats {
  const clean = (body ?? "")
    .replace(/```[\s\S]*?```/g, " code ")
    .replace(/`[^`]*`/g, " code ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~\-|]/g, " ")
    .trim();

  const cjkChars = (clean.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latinWords = clean
    .replace(/[\u4e00-\u9fff]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

  const words = locale === "zh" ? cjkChars + latinWords : latinWords + Math.round(cjkChars / 2);
  const minutes = Math.max(
    1,
    Math.ceil(latinWords / 225 + cjkChars / 420),
  );

  return {
    words,
    minutes,
    isoDuration: `PT${minutes}M`,
  };
}

export function formatBlogDate(date: Date, locale: SiteLocale): string {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: locale === "zh" ? "long" : "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function blogIndexHref(locale: SiteLocale): string {
  return localePath(locale, "/blog");
}

export function blogPostHref(locale: SiteLocale, slug: string): string {
  return localePath(locale, `/blog/${slug}`);
}

export function blogCategoryHref(locale: SiteLocale, category: BlogCategoryId): string {
  return localePath(locale, `/blog/category/${category}`);
}

export function blogTagHref(locale: SiteLocale, tag: string): string {
  return localePath(locale, `/blog/tag/${slugifyTag(tag)}`);
}

export async function getBlogPosts(locale: SiteLocale): Promise<EnrichedBlogPost[]> {
  const all = await getCollection("blog", (entry) => {
    if (entry.data.draft) return false;
    return getPostLocale(entry) === locale;
  });

  return all
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
    .map((entry) => {
      const slug = getPostSlug(entry);
      return {
        entry,
        slug,
        locale,
        href: blogPostHref(locale, slug),
        categoryHref: blogCategoryHref(locale, entry.data.category),
        reading: computeReadingStats(entry.body, locale),
      };
    });
}

export function getCategoriesWithCounts(posts: EnrichedBlogPost[]) {
  return BLOG_CATEGORIES.map((cat) => ({
    ...cat,
    count: posts.filter((p) => p.entry.data.category === cat.id).length,
  }));
}

export interface BlogTagSummary {
  slug: string;
  label: string;
  count: number;
}

export function getTagsWithCounts(posts: EnrichedBlogPost[]): BlogTagSummary[] {
  const map = new Map<string, BlogTagSummary>();
  for (const post of posts) {
    for (const rawTag of post.entry.data.tags) {
      const slug = slugifyTag(rawTag);
      if (!slug) continue;
      const existing = map.get(slug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(slug, { slug, label: rawTag, count: 1 });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function getRelatedPosts(
  current: EnrichedBlogPost,
  allPosts: EnrichedBlogPost[],
  limit = 3,
): EnrichedBlogPost[] {
  const others = allPosts.filter((p) => p.slug !== current.slug);
  const explicit = current.entry.data.relatedSlugs
    .map((s) => others.find((p) => p.slug === s))
    .filter((p): p is EnrichedBlogPost => Boolean(p));

  const currentTags = new Set(current.entry.data.tags.map(slugifyTag));
  const scored = others
    .filter((p) => !explicit.some((e) => e.slug === p.slug))
    .map((p) => {
      let score = 0;
      if (p.entry.data.category === current.entry.data.category) score += 3;
      for (const tag of p.entry.data.tags) {
        if (currentTags.has(slugifyTag(tag))) score += 2;
      }
      return { post: p, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.post.entry.data.pubDate.valueOf() - a.post.entry.data.pubDate.valueOf(),
    )
    .map((x) => x.post);

  return [...explicit, ...scored].slice(0, limit);
}

export function getAdjacentPosts(
  current: EnrichedBlogPost,
  allPosts: EnrichedBlogPost[],
): { newer: EnrichedBlogPost | null; older: EnrichedBlogPost | null } {
  const idx = allPosts.findIndex((p) => p.slug === current.slug);
  if (idx < 0) return { newer: null, older: null };
  return {
    newer: idx > 0 ? allPosts[idx - 1] : null,
    older: idx < allPosts.length - 1 ? allPosts[idx + 1] : null,
  };
}

export function buildBlogIndexJsonLd(locale: SiteLocale, posts: EnrichedBlogPost[]) {
  const zh = locale === "zh";
  const indexUrl = `${siteUrl}${blogIndexHref(locale)}`;
  const homeUrl = locale === "zh" ? `${siteUrl}/zh` : siteUrl;

  return [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: zh ? "首页" : "Home", item: homeUrl },
        { "@type": "ListItem", position: 2, name: zh ? "博客" : "Blog", item: indexUrl },
      ],
    },
    {
      "@type": "Blog",
      "@id": `${indexUrl}#blog`,
      url: indexUrl,
      name: zh ? "Acestes 博客" : "Acestes Blog",
      description: zh
        ? "关于开源 AI 智能体、桌面操控、安全自治与多机器人工作流的技术指南与工程笔记。"
        : "Technical guides, engineering deep dives, security practices, and multi-agent workflow playbooks from the Acestes team.",
      inLanguage: htmlLangFor(locale),
      publisher: { "@id": `${siteUrl}/#organization` },
      blogPost: posts.map((post) => ({
        "@type": "BlogPosting",
        headline: post.entry.data.title,
        description: post.entry.data.description,
        url: `${siteUrl}${post.href}`,
        image: new URL(post.entry.data.coverImage ?? post.entry.data.ogImage, siteUrl).toString(),
        datePublished: post.entry.data.pubDate.toISOString(),
        dateModified: (post.entry.data.updatedDate ?? post.entry.data.pubDate).toISOString(),
        author: {
          "@type": "Organization",
          name: post.entry.data.author,
          url: siteUrl,
        },
      })),
    },
    {
      "@type": "ItemList",
      name: zh ? "Acestes 博客文章列表" : "Acestes Blog Articles",
      itemListElement: posts.map((post, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${siteUrl}${post.href}`,
        name: post.entry.data.title,
      })),
    },
  ];
}

export function buildCategoryJsonLd(
  locale: SiteLocale,
  category: BlogCategoryMeta,
  posts: EnrichedBlogPost[],
) {
  const zh = locale === "zh";
  const catCopy = category[locale];
  const catUrl = `${siteUrl}${blogCategoryHref(locale, category.id)}`;
  const homeUrl = locale === "zh" ? `${siteUrl}/zh` : siteUrl;

  return [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: zh ? "首页" : "Home", item: homeUrl },
        {
          "@type": "ListItem",
          position: 2,
          name: zh ? "博客" : "Blog",
          item: `${siteUrl}${blogIndexHref(locale)}`,
        },
        { "@type": "ListItem", position: 3, name: catCopy.name, item: catUrl },
      ],
    },
    {
      "@type": "CollectionPage",
      "@id": `${catUrl}#collection`,
      url: catUrl,
      name: catCopy.seoTitle,
      description: catCopy.seoDescription,
      inLanguage: htmlLangFor(locale),
      isPartOf: { "@id": `${siteUrl}/#website` },
    },
    {
      "@type": "ItemList",
      name: catCopy.name,
      itemListElement: posts.map((post, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${siteUrl}${post.href}`,
        name: post.entry.data.title,
      })),
    },
  ];
}

export function buildTagJsonLd(locale: SiteLocale, tagLabel: string, tagSlug: string, posts: EnrichedBlogPost[]) {
  const zh = locale === "zh";
  const tagUrl = `${siteUrl}${localePath(locale, `/blog/tag/${tagSlug}`)}`;
  const homeUrl = locale === "zh" ? `${siteUrl}/zh` : siteUrl;

  return [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: zh ? "首页" : "Home", item: homeUrl },
        {
          "@type": "ListItem",
          position: 2,
          name: zh ? "博客" : "Blog",
          item: `${siteUrl}${blogIndexHref(locale)}`,
        },
        { "@type": "ListItem", position: 3, name: `#${tagLabel}`, item: tagUrl },
      ],
    },
    {
      "@type": "CollectionPage",
      "@id": `${tagUrl}#collection`,
      url: tagUrl,
      name: zh ? `标签：${tagLabel} | Acestes 博客` : `Tag: ${tagLabel} | Acestes Blog`,
      inLanguage: htmlLangFor(locale),
      isPartOf: { "@id": `${siteUrl}/#website` },
    },
    {
      "@type": "ItemList",
      name: tagLabel,
      itemListElement: posts.map((post, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${siteUrl}${post.href}`,
        name: post.entry.data.title,
      })),
    },
  ];
}

export function buildArticleJsonLd(post: EnrichedBlogPost) {
  const { entry, locale, href, categoryHref, reading } = post;
  const zh = locale === "zh";
  const category = BLOG_CATEGORY_MAP[entry.data.category][locale];
  const articleUrl = `${siteUrl}${href}`;
  const homeUrl = locale === "zh" ? `${siteUrl}/zh` : siteUrl;
  const imageUrl = new URL(entry.data.coverImage ?? entry.data.ogImage, siteUrl).toString();

  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: zh ? "首页" : "Home", item: homeUrl },
        {
          "@type": "ListItem",
          position: 2,
          name: zh ? "博客" : "Blog",
          item: `${siteUrl}${blogIndexHref(locale)}`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: category.name,
          item: `${siteUrl}${categoryHref}`,
        },
        { "@type": "ListItem", position: 4, name: entry.data.title, item: articleUrl },
      ],
    },
    {
      "@type": "BlogPosting",
      "@id": `${articleUrl}#article`,
      mainEntityOfPage: { "@id": `${articleUrl}#webpage` },
      isPartOf: { "@id": `${siteUrl}${blogIndexHref(locale)}#blog` },
      headline: entry.data.title,
      description: entry.data.description,
      image: {
        "@type": "ImageObject",
        url: imageUrl,
        width: 1200,
        height: 675,
      },
      datePublished: entry.data.pubDate.toISOString(),
      dateModified: (entry.data.updatedDate ?? entry.data.pubDate).toISOString(),
      articleSection: category.name,
      keywords: [...entry.data.keywords, ...entry.data.tags].join(", "),
      wordCount: reading.words,
      timeRequired: reading.isoDuration,
      inLanguage: htmlLangFor(locale),
      author: {
        "@type": "Organization",
        name: entry.data.author,
        url: siteUrl,
      },
      publisher: {
        "@id": `${siteUrl}/#organization`,
        name: site.name,
      },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["h1", "[data-article-standfirst]", "[data-article-tldr]"],
      },
    },
  ];

  if (entry.data.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      inLanguage: htmlLangFor(locale),
      mainEntity: entry.data.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    });
  }

  return graph;
}
