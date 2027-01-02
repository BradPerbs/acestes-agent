import {
  buildApiIndex,
  jsonResponse,
  loadCatalog,
  optionsResponse,
  queryAlternatives,
  queryBlog,
  queryConnectors,
  queryFaq,
  queryTemplates,
  searchCatalog,
} from "../../_lib/catalog.js";

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const rawPath = context.params?.path;
  const segments = Array.isArray(rawPath)
    ? rawPath.filter(Boolean)
    : rawPath
      ? [String(rawPath)]
      : [];

  if (segments.length === 1 && segments[0] === "catalog.json") {
    return context.next();
  }

  const url = new URL(context.request.url);
  const sp = url.searchParams;
  const catalog = await loadCatalog(context);

  if (segments.length === 0) {
    return jsonResponse(buildApiIndex(catalog));
  }

  const resource = segments[0].toLowerCase();
  const subId = segments[1] || undefined;

  switch (resource) {
    case "product":
    case "release":
      return jsonResponse(catalog.product);

    case "plans":
    case "pricing":
      return jsonResponse(catalog.plans);

    case "connectors": {
      const result = await queryConnectors(context, {
        q: sp.get("q") || "",
        category: sp.get("category") || "",
        oauth: sp.get("oauth"),
        one_click: sp.get("one_click"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
      return jsonResponse(result);
    }

    case "templates": {
      const result = queryTemplates(catalog, {
        slug: subId || sp.get("slug") || "",
        category: sp.get("category") || "",
        q: sp.get("q") || "",
      });
      if ((subId || sp.get("slug")) && !result.item) {
        return jsonResponse({ error: "Template not found", slug: subId || sp.get("slug") }, 404);
      }
      return jsonResponse(result);
    }

    case "alternatives": {
      const result = queryAlternatives(catalog, {
        slug: subId || sp.get("slug") || "",
        q: sp.get("q") || "",
      });
      if ((subId || sp.get("slug")) && !result.item) {
        return jsonResponse({ error: "Alternative not found", slug: subId || sp.get("slug") }, 404);
      }
      return jsonResponse(result);
    }

    case "blog": {
      const result = queryBlog(catalog, {
        slug: subId || sp.get("slug") || "",
        category: sp.get("category") || "",
        tag: sp.get("tag") || "",
        q: sp.get("q") || "",
      });
      if ((subId || sp.get("slug")) && !result.item) {
        return jsonResponse({ error: "Article not found", slug: subId || sp.get("slug") }, 404);
      }
      return jsonResponse(result);
    }

    case "faq": {
      const result = queryFaq(catalog, {
        category: sp.get("category") || "",
        q: sp.get("q") || "",
      });
      return jsonResponse(result);
    }

    case "search": {
      const q = sp.get("q") || "";
      if (!q.trim()) {
        return jsonResponse(
          { error: "Missing required query parameter: q", example: "https://tryacestes.com/api/v1/search?q=telegram" },
          400,
        );
      }
      const result = await searchCatalog(context, { q, limit: sp.get("limit") });
      return jsonResponse(result);
    }

    default:
      return jsonResponse(
        {
          error: "Endpoint not found",
          path: `/api/v1/${segments.join("/")}`,
          available_endpoints: buildApiIndex(catalog).endpoints,
        },
        404,
      );
  }
}
