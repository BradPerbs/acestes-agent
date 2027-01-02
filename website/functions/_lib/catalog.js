/**
 * Shared catalog loader and query helpers for Acestes Cloudflare Pages Functions
 * (/api, /api/v1/*, and /mcp). Reads the build-time static JSON bundles directly
 * from Cloudflare Pages ASSETS so API and MCP responses stay 100% in sync with the site.
 */

export const BASE_URL = "https://tryacestes.com";
export const API_BASE_URL = `${BASE_URL}/api/v1`;
export const API_VERSION = "1.0.0";

export const DISCOVERY_LINK_HEADER =
  '</llms.txt>; rel="describedby"; type="text/plain", </openapi.yaml>; rel="alternate"; type="application/yaml", </openapi.json>; rel="alternate"; type="application/json", </.well-known/mcp.json>; rel="alternate"; type="application/json"';

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
};

let cachedCatalog = null;
let cachedAllConnectors = null;

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      Link: DISCOVERY_LINK_HEADER,
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function optionsResponse() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

async function fetchAssetJson(context, assetPath) {
  const url = new URL(assetPath, context.request.url);
  const fetcher = context.env?.ASSETS?.fetch ? context.env.ASSETS.fetch.bind(context.env.ASSETS) : fetch;
  const res = await fetcher(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to load static asset ${assetPath}: HTTP ${res.status}`);
  }
  return res.json();
}

export async function loadCatalog(context) {
  if (cachedCatalog) return cachedCatalog;
  cachedCatalog = await fetchAssetJson(context, "/api/v1/catalog.json");
  return cachedCatalog;
}

export async function loadAllConnectors(context) {
  if (cachedAllConnectors) return cachedAllConnectors;
  const [catalog, registry] = await Promise.all([
    loadCatalog(context),
    fetchAssetJson(context, "/connectors-directory.json").catch(() => []),
  ]);

  const seen = new Set();
  const combined = [];

  for (const item of catalog.connectors?.flagship || []) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    combined.push({ ...item, flagship: true });
  }

  if (Array.isArray(registry)) {
    for (const item of registry) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push({
        id: item.id,
        name: item.name,
        category: item.category,
        description: item.description,
        transport: item.transport || "http",
        domain: item.domain || null,
        homepage: item.homepage || null,
        auth: item.auth || null,
        one_click: Boolean(item.oneClick),
        popular: Boolean(item.popular),
        flagship: false,
      });
    }
  }

  cachedAllConnectors = combined;
  return cachedAllConnectors;
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function matchesQuery(fields, query) {
  const q = normalizeText(query);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = fields.map((f) => normalizeText(f)).join(" ");
  return tokens.every((token) => haystack.includes(token));
}

function parseBool(value) {
  if (value === true || value === "true" || value === "1") return true;
  if (value === false || value === "false" || value === "0") return false;
  return null;
}

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function buildApiIndex(catalog) {
  return {
    name: "Acestes Public Catalog API",
    version: API_VERSION,
    base_url: API_BASE_URL,
    openapi_spec: `${BASE_URL}/openapi.yaml`,
    openapi_json: `${BASE_URL}/openapi.json`,
    ai_plugin_manifest: `${BASE_URL}/.well-known/ai-plugin.json`,
    mcp_manifest: `${BASE_URL}/.well-known/mcp.json`,
    mcp_endpoint: `${BASE_URL}/mcp`,
    llms_txt: `${BASE_URL}/llms.txt`,
    endpoints: {
      index: `${API_BASE_URL}`,
      product: `${API_BASE_URL}/product`,
      plans: `${API_BASE_URL}/plans`,
      connectors: `${API_BASE_URL}/connectors`,
      templates: `${API_BASE_URL}/templates`,
      alternatives: `${API_BASE_URL}/alternatives`,
      blog: `${API_BASE_URL}/blog`,
      faq: `${API_BASE_URL}/faq`,
      search: `${API_BASE_URL}/search`,
      catalog_snapshot: `${API_BASE_URL}/catalog.json`,
    },
    catalog_stats: {
      version: catalog.product?.version ?? null,
      released: catalog.product?.released ?? null,
      connectors_total: catalog.connectors?.stats?.total ?? 0,
      connectors_oauth: catalog.connectors?.stats?.oauth ?? 0,
      connectors_one_click: catalog.connectors?.stats?.oneClick ?? 0,
      templates_count: catalog.templates?.items?.length ?? 0,
      alternatives_count: catalog.alternatives?.items?.length ?? 0,
      blog_articles_count: catalog.blog?.items?.length ?? 0,
      faq_count: catalog.faq?.length ?? 0,
    },
  };
}

export async function queryConnectors(context, opts = {}) {
  const [catalog, all] = await Promise.all([loadCatalog(context), loadAllConnectors(context)]);
  const q = normalizeText(opts.q);
  const category = normalizeText(opts.category);
  const oauth = parseBool(opts.oauth);
  const oneClick = parseBool(opts.one_click ?? opts.oneClick);
  const limit = clampInt(opts.limit, 25, 1, 100);
  const offset = clampInt(opts.offset, 0, 0, 10000);

  let filtered = all;
  if (category && category !== "all") {
    filtered = filtered.filter((c) => normalizeText(c.category) === category);
  }
  if (oauth === true) {
    filtered = filtered.filter((c) => c.auth === "oauth");
  }
  if (oneClick === true) {
    filtered = filtered.filter((c) => c.one_click);
  }
  if (q) {
    filtered = filtered.filter((c) =>
      matchesQuery([c.id, c.name, c.category, c.description, c.domain], q),
    );
  }

  return {
    directory_url: catalog.connectors?.directory_url,
    total_catalog: all.length,
    matched: filtered.length,
    limit,
    offset,
    categories: catalog.connectors?.categories || [],
    items: filtered.slice(offset, offset + limit),
  };
}

export function queryTemplates(catalog, opts = {}) {
  const slug = normalizeText(opts.slug);
  const category = normalizeText(opts.category);
  const q = normalizeText(opts.q);
  const all = catalog.templates?.items || [];

  if (slug) {
    const match = all.find((t) => normalizeText(t.slug) === slug);
    return {
      directory_url: catalog.templates?.directory_url,
      matched: match ? 1 : 0,
      item: match || null,
    };
  }

  let filtered = all;
  if (category && category !== "all") {
    filtered = filtered.filter((t) => normalizeText(t.category) === category);
  }
  if (q) {
    filtered = filtered.filter((t) =>
      matchesQuery(
        [t.slug, t.title, t.category, t.tagline, t.summary, ...(t.handles || [])],
        q,
      ),
    );
  }

  return {
    directory_url: catalog.templates?.directory_url,
    categories: catalog.templates?.categories || [],
    total: all.length,
    matched: filtered.length,
    items: filtered,
  };
}

export function queryAlternatives(catalog, opts = {}) {
  const slug = normalizeText(opts.slug).replace(/-alternative$/, "");
  const q = normalizeText(opts.q);
  const all = catalog.alternatives?.items || [];

  if (slug) {
    const match = all.find((item) => normalizeText(item.slug) === slug);
    return {
      directory_url: catalog.alternatives?.directory_url,
      matched: match ? 1 : 0,
      item: match || null,
    };
  }

  let filtered = all;
  if (q) {
    filtered = filtered.filter((item) =>
      matchesQuery([item.slug, item.name, item.maker, item.category, item.summary, item.hero_lead], q),
    );
  }

  return {
    directory_url: catalog.alternatives?.directory_url,
    total: all.length,
    matched: filtered.length,
    items: filtered.map((item) => ({
      slug: item.slug,
      name: item.name,
      maker: item.maker,
      category: item.category,
      summary: item.summary,
      url: item.url,
      glance: item.glance,
      price_compare: item.price_compare,
    })),
  };
}

export function queryBlog(catalog, opts = {}) {
  const slug = normalizeText(opts.slug);
  const category = normalizeText(opts.category);
  const tag = normalizeText(opts.tag);
  const q = normalizeText(opts.q);
  const all = catalog.blog?.items || [];

  if (slug) {
    const match = all.find((post) => normalizeText(post.slug) === slug);
    return {
      directory_url: catalog.blog?.directory_url,
      rss_url: catalog.blog?.rss_url,
      matched: match ? 1 : 0,
      item: match || null,
    };
  }

  let filtered = all;
  if (category && category !== "all") {
    filtered = filtered.filter((post) => normalizeText(post.category) === category);
  }
  if (tag) {
    filtered = filtered.filter((post) =>
      (post.tags || []).some((t) => normalizeText(t) === tag),
    );
  }
  if (q) {
    filtered = filtered.filter((post) =>
      matchesQuery([post.slug, post.title, post.description, post.category_label, ...(post.tags || [])], q),
    );
  }

  return {
    directory_url: catalog.blog?.directory_url,
    rss_url: catalog.blog?.rss_url,
    total: all.length,
    matched: filtered.length,
    items: filtered,
  };
}

export function queryFaq(catalog, opts = {}) {
  const category = normalizeText(opts.category);
  const q = normalizeText(opts.q);
  const all = catalog.faq || [];

  let filtered = all;
  if (category && category !== "all") {
    filtered = filtered.filter((item) => normalizeText(item.category) === category);
  }
  if (q) {
    filtered = filtered.filter((item) => matchesQuery([item.question, item.answer, item.category], q));
  }

  return {
    total: all.length,
    matched: filtered.length,
    items: filtered,
  };
}

export async function searchCatalog(context, opts = {}) {
  const q = String(opts.q || "").trim();
  const limit = clampInt(opts.limit, 10, 1, 50);
  const catalog = await loadCatalog(context);

  const [connectors, templates, alternatives, blog, faq] = await Promise.all([
    queryConnectors(context, { q, limit }),
    Promise.resolve(queryTemplates(catalog, { q })),
    Promise.resolve(queryAlternatives(catalog, { q })),
    Promise.resolve(queryBlog(catalog, { q })),
    Promise.resolve(queryFaq(catalog, { q })),
  ]);

  return {
    query: q,
    counts: {
      connectors: connectors.matched,
      templates: templates.matched,
      alternatives: alternatives.matched,
      blog: blog.matched,
      faq: faq.matched,
    },
    connectors: connectors.items.slice(0, limit),
    templates: templates.items.slice(0, limit),
    alternatives: alternatives.items.slice(0, limit),
    blog: blog.items.slice(0, limit),
    faq: faq.items.slice(0, limit),
  };
}
