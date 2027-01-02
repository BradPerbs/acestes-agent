import {
  BASE_URL,
  CORS_HEADERS,
  DISCOVERY_LINK_HEADER,
  jsonResponse,
  loadCatalog,
  optionsResponse,
  queryAlternatives,
  queryBlog,
  queryConnectors,
  queryFaq,
  queryTemplates,
} from "./_lib/catalog.js";

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

const SERVER_INFO = {
  name: "acestes",
  title: "Acestes",
  version: "1.0.0",
};

const SERVER_INSTRUCTIONS =
  "Read-only discovery MCP server for Acestes Desktop and Acestes Cloud. Use these tools to look up the latest Desktop release and installers, Cloud pricing plans and bundled AI allowances, 2,558+ curated MCP connectors, bot templates with starter rules, competitor comparisons, engineering blog guides, and FAQs.";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const MCP_TOOLS = [
  {
    name: "get_acestes_overview",
    title: "Get Acestes overview",
    description:
      "Get Acestes Desktop and Acestes Cloud product overview, latest release version, GitHub stars, OS installer download URLs (Windows, macOS, Linux), messaging channels, and official links.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_pricing_plans",
    title: "Get Acestes pricing plans",
    description:
      "Get current pricing for Acestes Desktop (Free forever) and Acestes Cloud (Pro and Max), including monthly/yearly rates, 7-day Pro trial, AI allowances, and included frontier models.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_connectors",
    title: "Search Acestes MCP connectors",
    description:
      "Search the 2,558+ curated MCP connectors directory by keyword, category, OAuth support, or one-click availability.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search keyword across connector name, description, and domain." },
        category: {
          type: "string",
          enum: [
            "productivity",
            "communication",
            "developer",
            "web",
            "data",
            "ops",
            "sales",
            "marketing",
            "finance",
            "design",
            "files",
            "ai",
            "other",
          ],
          description: "Optional category filter.",
        },
        oauth: { type: "boolean", description: "Filter to OAuth-enabled connectors." },
        one_click: { type: "boolean", description: "Filter to one-click install connectors." },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Max results to return (default 20)." },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "list_bot_templates",
    title: "List Acestes bot templates",
    description:
      "List or search ready-to-use Acestes bot templates (IT Helpdesk, Server Caretaker, etc.) with tasks, setup steps, and starter rules.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search keyword." },
        category: { type: "string", description: "Optional category (IT & Desktop, Servers, Operations, Engineering, Reports)." },
        slug: { type: "string", description: "Optional template slug to fetch a single template." },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "compare_alternatives",
    title: "Compare Acestes with alternatives",
    description:
      "Compare Acestes with competing AI agent platforms (Devin, Manus, OpenClaw, Grok Bot, Claude Cowork, Lindy, etc.). Pass a slug for the full side-by-side table and FAQs.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search keyword across competitor name and summary." },
        slug: { type: "string", description: "Optional competitor slug (e.g. devin, manus, openclaw, grok-bot)." },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_blog_guides",
    title: "Search Acestes blog guides",
    description:
      "Search Acestes engineering, security, workflow, setup, and comparison articles.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search keyword." },
        category: {
          type: "string",
          enum: ["guides", "engineering", "security", "workflows", "comparisons"],
          description: "Optional blog category.",
        },
        tag: { type: "string", description: "Optional exact tag." },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_faq",
    title: "Search Acestes FAQ",
    description:
      "Search Acestes frequently asked questions across general, desktop, cloud, and security topics.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search keyword." },
        category: {
          type: "string",
          enum: ["general", "desktop", "cloud", "security"],
          description: "Optional FAQ topic.",
        },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
];

function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id, code, message, data) {
  const error = data !== undefined ? { code, message, data } : { code, message };
  return { jsonrpc: "2.0", id: id ?? null, error };
}

function mcpJson(body, status = 200, protocolVersion = DEFAULT_PROTOCOL_VERSION) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "MCP-Protocol-Version": protocolVersion,
      Link: DISCOVERY_LINK_HEADER,
      ...CORS_HEADERS,
    },
  });
}

async function runTool(context, name, args = {}) {
  const catalog = await loadCatalog(context);

  switch (name) {
    case "get_acestes_overview":
      return catalog.product;

    case "get_pricing_plans":
      return catalog.plans;

    case "search_connectors":
      return queryConnectors(context, {
        q: args.q || "",
        category: args.category || "",
        oauth: args.oauth,
        one_click: args.one_click,
        limit: args.limit ?? 20,
      });

    case "list_bot_templates":
      return queryTemplates(catalog, {
        q: args.q || "",
        category: args.category || "",
        slug: args.slug || "",
      });

    case "compare_alternatives":
      return queryAlternatives(catalog, {
        q: args.q || "",
        slug: args.slug || "",
      });

    case "search_blog_guides":
      return queryBlog(catalog, {
        q: args.q || "",
        category: args.category || "",
        tag: args.tag || "",
      });

    case "search_faq":
      return queryFaq(catalog, {
        q: args.q || "",
        category: args.category || "",
      });

    default:
      return null;
  }
}

async function handleRpcMessage(context, msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return rpcError(null, -32600, "Invalid Request");
  }
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(msg.id ?? null, -32600, "Invalid Request: expected jsonrpc 2.0 and string method");
  }

  const isNotification = msg.id === undefined || msg.id === null;

  if (msg.method === "notifications/initialized" || msg.method.startsWith("notifications/")) {
    return isNotification ? null : rpcResult(msg.id, {});
  }

  if (msg.method === "initialize") {
    const requestedVersion = msg.params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
      ? requestedVersion
      : DEFAULT_PROTOCOL_VERSION;
    return rpcResult(msg.id, {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: SERVER_INFO,
      instructions: SERVER_INSTRUCTIONS,
    });
  }

  if (msg.method === "ping") {
    return rpcResult(msg.id, {});
  }

  if (msg.method === "tools/list") {
    return rpcResult(msg.id, { tools: MCP_TOOLS });
  }

  if (msg.method === "tools/call") {
    const toolName = msg.params?.name;
    const toolArgs = msg.params?.arguments ?? {};
    if (typeof toolName !== "string" || !toolName) {
      return rpcError(msg.id, -32602, "Invalid params: missing tool name");
    }
    if (typeof toolArgs !== "object" || Array.isArray(toolArgs)) {
      return rpcError(msg.id, -32602, "Invalid params: arguments must be an object");
    }

    const exists = MCP_TOOLS.some((t) => t.name === toolName);
    if (!exists) {
      return rpcError(msg.id, -32602, `Unknown tool: ${toolName}`);
    }

    try {
      const output = await runTool(context, toolName, toolArgs);
      return rpcResult(msg.id, {
        content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
        structuredContent: output,
        isError: false,
      });
    } catch (err) {
      return rpcResult(msg.id, {
        content: [{ type: "text", text: `Tool execution failed: ${err?.message || "unknown error"}` }],
        isError: true,
      });
    }
  }

  return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
}

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestDelete() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet() {
  return jsonResponse({
    name: SERVER_INFO.name,
    title: SERVER_INFO.title,
    version: SERVER_INFO.version,
    description: SERVER_INSTRUCTIONS,
    endpoint: `${BASE_URL}/mcp`,
    transport: "streamable-http",
    setup: {
      claude_code: `claude mcp add --transport http acestes ${BASE_URL}/mcp`,
    },
    tools: MCP_TOOLS.map((t) => t.name),
  });
}

export async function onRequestPost(context) {
  let payload;
  try {
    payload = await context.request.json();
  } catch {
    return mcpJson(rpcError(null, -32700, "Parse error: invalid JSON"), 400);
  }

  const headerVersion = context.request.headers.get("MCP-Protocol-Version");
  const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(headerVersion)
    ? headerVersion
    : DEFAULT_PROTOCOL_VERSION;

  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return mcpJson(rpcError(null, -32600, "Invalid Request: empty batch"), 400, protocolVersion);
    }
    const responses = [];
    for (const msg of payload) {
      const res = await handleRpcMessage(context, msg);
      if (res !== null) responses.push(res);
    }
    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return mcpJson(responses, 200, protocolVersion);
  }

  const result = await handleRpcMessage(context, payload);
  if (result === null) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  const negotiatedVersion = result?.result?.protocolVersion || protocolVersion;
  return mcpJson(result, 200, negotiatedVersion);
}
