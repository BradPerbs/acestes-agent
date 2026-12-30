import type { APIRoute } from "astro";
import { BLOG_CATEGORY_MAP, getBlogPosts } from "@/lib/blog";
import { siteUrl } from "@/lib/site";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const GET: APIRoute = async () => {
  const posts = await getBlogPosts("zh");
  const lastBuildDate = posts[0]?.entry.data.pubDate.toUTCString() ?? new Date().toUTCString();

  const items = posts
    .map((post) => {
      const url = `${siteUrl}${post.href}`;
      const imageUrl = new URL(post.entry.data.coverImage ?? post.entry.data.ogImage, siteUrl).toString();
      const category = BLOG_CATEGORY_MAP[post.entry.data.category].zh.name;
      const categoriesXml = [category, ...post.entry.data.tags]
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join("\n");

      return `    <item>
      <title>${escapeXml(post.entry.data.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${post.entry.data.pubDate.toUTCString()}</pubDate>
      <description>${escapeXml(post.entry.data.description)}</description>
      <enclosure url="${escapeXml(imageUrl)}" type="image/jpeg" length="0" />
${categoriesXml}
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Acestes 博客</title>
    <link>${escapeXml(`${siteUrl}/zh/blog`)}</link>
    <description>${escapeXml("来自 Acestes 团队的 AI 智能体实战指南、工程架构笔记与安全实践。")}</description>
    <language>zh-cn</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${escapeXml(`${siteUrl}/zh/rss.xml`)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
};
