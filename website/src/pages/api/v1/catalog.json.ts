import type { APIRoute } from "astro";
import { alternativeHref, alternatives } from "@/lib/alternatives-data";
import { BLOG_CATEGORY_MAP, getBlogPosts } from "@/lib/blog";
import { botTemplates, TEMPLATE_CATEGORIES, TEMPLATE_TOOLS } from "@/lib/bot-templates";
import {
  CONNECTOR_CATEGORIES,
  CONNECTOR_STATS,
  FLAGSHIP_CONNECTORS,
  INITIAL_CATEGORY_COUNTS,
} from "@/lib/connectors-data";
import { faqItems } from "@/lib/faq-data";
import { builds, downloadUrl, site, siteUrl } from "@/lib/site";

export const GET: APIRoute = async () => {
  const posts = await getBlogPosts("en");

  const payload = {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    product: {
      name: site.name,
      short_name: site.shortName,
      tagline: site.tagline,
      description: site.description,
      version: site.version,
      released: site.released,
      github_stars: site.stars,
      editions: {
        desktop: {
          name: "Acestes Desktop",
          price: "Free forever (fair-code)",
          platforms: ["Windows", "macOS", "Linux"],
          url: `${siteUrl}/desktop`,
        },
        cloud: {
          name: "Acestes Cloud",
          price: "From $20/month (7-day free trial on Pro)",
          platforms: ["Web", "Mobile Safari", "Hosted Linux & Windows computers"],
          url: `${siteUrl}/cloud`,
          app_url: site.cloud,
        },
      },
      channels: [
        "Telegram",
        "Slack",
        "Microsoft Teams",
        "Discord",
        "WhatsApp",
        "Google Chat",
        "Matrix",
        "Signed HTTP Webhooks",
      ],
      downloads: builds.map((b) => ({
        os: b.os,
        system: b.system,
        detail: b.detail,
        file: b.file,
        url: downloadUrl(b.file),
      })),
      links: {
        website: siteUrl,
        cloud_app: site.cloud,
        github: site.repo,
        releases: site.releases,
        latest_release: site.latest,
        issues: site.issues,
        roadmap: site.roadmap,
        license: site.license,
        x: site.x,
        rss: `${siteUrl}/rss.xml`,
      },
    },
    plans: {
      currency: "USD",
      pricing_url: `${siteUrl}/pricing`,
      included_cloud_models: [
        "GPT 6.3 Astra",
        "Opus 5.6",
        "Sonnet 5.6",
        "Gemini Neon",
        "Gemini Helium",
      ],
      tiers: [
        {
          id: "free",
          name: "Free",
          edition: "Acestes Desktop",
          price_monthly_usd: 0,
          price_yearly_usd: 0,
          billing: "Free forever",
          badge: "Open source",
          summary: "Unlimited bots on your own machine, with the AI plans you already pay for.",
          highlights: [
            "Every feature unlocked, zero token markup",
            "Controls your browser, desktop apps, and SSH servers",
            "Message from Telegram, Slack, Discord, or Matrix",
            "Open source on GitHub, runs locally",
          ],
        },
        {
          id: "pro",
          name: "Pro",
          edition: "Acestes Cloud",
          price_monthly_usd: 20,
          price_yearly_usd: 200,
          trial_days: 7,
          monthly_ai_allowance_usd: 50,
          badge: "7-day free trial",
          summary: "A 24/7 cloud computer with $50/mo of frontier AI already wired in.",
          highlights: [
            "Everything in Free",
            "Runs 24/7 while your laptop is closed",
            "Live desktop, file editor, and HTTPS previews in any browser",
            "All 8 channels: Telegram, Slack, Teams, WhatsApp & webhooks",
          ],
        },
        {
          id: "max",
          name: "Max",
          edition: "Acestes Cloud",
          price_monthly_usd: 100,
          price_yearly_usd: 1000,
          monthly_ai_allowance_usd: 250,
          summary: "Heavy all-day automation with $250/mo of frontier AI included.",
          highlights: [
            "Everything in Pro",
            "5x monthly AI allowance ($250 across all included models)",
            "Built for parallel bots, group chats, and non-stop schedules",
            "Runs 24/7 from any browser or phone",
          ],
        },
      ],
    },
    connectors: {
      directory_url: `${siteUrl}/connectors`,
      registry_json_url: `${siteUrl}/connectors-directory.json`,
      stats: CONNECTOR_STATS,
      categories: CONNECTOR_CATEGORIES.map((c) => ({
        id: c.id,
        label: c.label,
        count: INITIAL_CATEGORY_COUNTS[c.id] ?? 0,
      })),
      flagship: FLAGSHIP_CONNECTORS.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        description: c.description,
        transport: c.transport,
        domain: c.domain ?? null,
        homepage: c.homepage ?? null,
        auth: c.auth ?? null,
        one_click: Boolean(c.oneClick),
        popular: Boolean(c.popular),
      })),
    },
    templates: {
      directory_url: `${siteUrl}/templates`,
      categories: TEMPLATE_CATEGORIES,
      items: botTemplates.map((t) => ({
        slug: t.slug,
        title: t.title,
        category: t.category,
        tagline: t.tagline,
        summary: t.summary,
        featured: Boolean(t.featured),
        tools: t.tools.map((id) => ({ id, label: TEMPLATE_TOOLS[id]?.label ?? id })),
        handles: t.handles,
        steps: t.steps,
        starter_rules: t.starterRules,
        url: `${siteUrl}/templates/${t.slug}`,
      })),
    },
    alternatives: {
      directory_url: `${siteUrl}/alternatives`,
      items: alternatives.map((item) => ({
        slug: item.slug,
        name: item.name,
        short_name: item.shortName,
        maker: item.maker,
        category: item.category,
        featured: Boolean(item.featured),
        summary: item.cardSummary,
        hero_lead: item.heroLead,
        url: `${siteUrl}${alternativeHref(item.slug)}`,
        glance: item.glance,
        matrix: item.matrix,
        price_compare: item.priceCompare,
        choose_acestes: item.chooseAcestes,
        choose_competitor: item.chooseCompetitor,
        rows: item.rows,
        faqs: item.faqs,
      })),
    },
    blog: {
      directory_url: `${siteUrl}/blog`,
      rss_url: `${siteUrl}/rss.xml`,
      items: posts.map((post) => ({
        slug: post.slug,
        title: post.entry.data.title,
        description: post.entry.data.description,
        category: post.entry.data.category,
        category_label: BLOG_CATEGORY_MAP[post.entry.data.category].en.name,
        tags: post.entry.data.tags,
        pub_date: post.entry.data.pubDate.toISOString(),
        reading_time_minutes: post.reading.minutes,
        url: `${siteUrl}${post.href}`,
      })),
    },
    faq: faqItems.map((item) => ({
      category: item.category ?? "general",
      question: item.q,
      answer: item.a,
    })),
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
};
