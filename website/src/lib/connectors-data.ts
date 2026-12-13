export type WebsiteConnectorCategory =
  | "productivity"
  | "communication"
  | "developer"
  | "web"
  | "data"
  | "ops"
  | "sales"
  | "marketing"
  | "finance"
  | "design"
  | "files"
  | "ai"
  | "other";

export interface WebsiteConnector {
  id: string;
  name: string;
  category: WebsiteConnectorCategory;
  description: string;
  transport: "http";
  icon?: string;
  iconUrl?: string;
  domain?: string;
  homepage?: string;
  popular?: boolean;
  auth?: "oauth" | "token" | "none";
  source?: "registry";
  oneClick?: boolean;
}

export const CONNECTOR_CATEGORIES: Array<{ id: WebsiteConnectorCategory; label: string }> = [
  { id: "productivity", label: "Productivity" },
  { id: "communication", label: "Communication" },
  { id: "developer", label: "Developer" },
  { id: "web", label: "Web & search" },
  { id: "data", label: "Data & analytics" },
  { id: "ops", label: "Cloud & ops" },
  { id: "sales", label: "Sales & CRM" },
  { id: "marketing", label: "Marketing & CMS" },
  { id: "finance", label: "Finance & billing" },
  { id: "design", label: "Design & media" },
  { id: "files", label: "Files & storage" },
  { id: "ai", label: "AI & automation" },
  { id: "other", label: "Other" },
];

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CONNECTOR_CATEGORIES.map((c) => [c.id, c.label]),
);

export const CONNECTOR_STATS = {
  total: 2558,
  oauth: 707,
  oneClick: 786,
  categories: CONNECTOR_CATEGORIES.length,
} as const;

export const INITIAL_CATEGORY_COUNTS: Record<string, number> = {
  "all": 2558,
  "oauth": 707,
  "files": 79,
  "productivity": 138,
  "communication": 209,
  "developer": 60,
  "web": 317,
  "data": 81,
  "ops": 170,
  "sales": 161,
  "marketing": 278,
  "finance": 144,
  "design": 184,
  "ai": 348,
  "other": 389
};

export const FLAGSHIP_CONNECTORS: WebsiteConnector[] = [
  {
    "id": "google-drive",
    "name": "Google Drive",
    "category": "files",
    "description": "Search, read and organize files and documents stored in Google Drive.",
    "transport": "http",
    "icon": "googledrive",
    "homepage": "https://github.com/modelcontextprotocol/servers-archived/tree/main/src/gdrive",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "dropbox",
    "name": "Dropbox",
    "category": "files",
    "description": "List, read, upload and share files in your Dropbox account.",
    "transport": "http",
    "icon": "dropbox",
    "homepage": "https://www.dropbox.com/developers",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "box",
    "name": "Box",
    "category": "files",
    "description": "Search, read, and manage files and folders on Box's hosted MCP server.",
    "transport": "http",
    "icon": "box",
    "homepage": "https://developer.box.com/"
  },
  {
    "id": "notion",
    "name": "Notion",
    "category": "productivity",
    "description": "Search, read, create and update Notion pages, blocks and databases.",
    "transport": "http",
    "icon": "notion",
    "homepage": "https://developers.notion.com/docs/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "linear",
    "name": "Linear",
    "category": "productivity",
    "description": "Create, search and update issues, projects, cycles and comments on Linear.",
    "transport": "http",
    "icon": "linear",
    "homepage": "https://linear.app/docs/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "jira",
    "name": "Jira",
    "category": "productivity",
    "description": "Search issues, update transitions, add comments and inspect boards in Jira.",
    "transport": "http",
    "icon": "jira",
    "homepage": "https://www.atlassian.com/platform/remote-mcp-server",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "confluence",
    "name": "Confluence",
    "category": "productivity",
    "description": "Search spaces, read documentation pages and publish updates in Confluence.",
    "transport": "http",
    "icon": "confluence",
    "homepage": "https://www.atlassian.com/platform/remote-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "atlassian",
    "name": "Atlassian Cloud",
    "category": "productivity",
    "description": "Atlassian's hosted remote server covering Jira and Confluence together.",
    "transport": "http",
    "icon": "jira",
    "homepage": "https://www.atlassian.com/platform/remote-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "google-calendar",
    "name": "Google Calendar",
    "category": "productivity",
    "description": "List events, check availability and create or update meetings on Google Calendar.",
    "transport": "http",
    "icon": "googlecalendar",
    "homepage": "https://www.npmjs.com/package/mcp-server-google-calendar",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "airtable",
    "name": "Airtable",
    "category": "productivity",
    "description": "Inspect bases, query tables and create or update records in Airtable.",
    "transport": "http",
    "icon": "airtable",
    "homepage": "https://github.com/domdomegg/airtable-mcp-server",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "asana",
    "name": "Asana",
    "category": "productivity",
    "description": "Search tasks, inspect projects and update work items in Asana.",
    "transport": "http",
    "icon": "asana",
    "homepage": "https://developers.asana.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "clickup",
    "name": "ClickUp",
    "category": "productivity",
    "description": "Browse workspaces, lists and tasks and update status or comments in ClickUp.",
    "transport": "http",
    "icon": "clickup",
    "homepage": "https://www.npmjs.com/package/mcp-server-clickup",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "monday",
    "name": "monday.com",
    "category": "productivity",
    "description": "Read and update boards, items and columns on monday.com's hosted MCP server.",
    "transport": "http",
    "icon": "mondaydotcom",
    "homepage": "https://developer.monday.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "trello",
    "name": "Trello",
    "category": "productivity",
    "description": "Read boards and lists, create cards and move tasks across columns in Trello.",
    "transport": "http",
    "icon": "trello",
    "homepage": "https://www.npmjs.com/package/mcp-server-trello",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "todoist",
    "name": "Todoist",
    "category": "productivity",
    "description": "Create, complete, filter and organize tasks and projects on Todoist.",
    "transport": "http",
    "icon": "todoist",
    "homepage": "https://ai.todoist.net/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "calendly",
    "name": "Calendly",
    "category": "productivity",
    "description": "Check scheduled events, invitees and event types in Calendly.",
    "transport": "http",
    "icon": "calendly",
    "homepage": "https://developer.calendly.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "zoom",
    "name": "Zoom",
    "category": "productivity",
    "description": "List meetings, schedule calls and inspect recordings in Zoom.",
    "transport": "http",
    "icon": "zoom",
    "homepage": "https://developers.zoom.us/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "outlook-calendar",
    "name": "Outlook Calendar",
    "category": "productivity",
    "description": "Check availability, view events and schedule meetings in Microsoft Outlook.",
    "transport": "http",
    "icon": "microsoftoutlook",
    "homepage": "https://learn.microsoft.com/graph/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "google-docs",
    "name": "Google Docs",
    "category": "productivity",
    "description": "Read, draft and edit Google Docs documents via Google Drive credentials.",
    "transport": "http",
    "icon": "googledocs",
    "homepage": "https://developers.google.com/docs/api",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "google-sheets",
    "name": "Google Sheets",
    "category": "productivity",
    "description": "Read ranges, update cells and inspect sheets in Google Spreadsheets.",
    "transport": "http",
    "icon": "googlesheets",
    "homepage": "https://developers.google.com/sheets/api",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "slack",
    "name": "Slack",
    "category": "communication",
    "description": "Read channels, search threads and post messages with a Slack bot token.",
    "transport": "http",
    "icon": "slack",
    "homepage": "https://github.com/modelcontextprotocol/servers-archived/tree/main/src/slack",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gmail",
    "name": "Gmail",
    "category": "communication",
    "description": "Search messages, read threads, draft replies and organize labels in Gmail.",
    "transport": "http",
    "icon": "gmail",
    "homepage": "https://www.npmjs.com/package/mcp-server-gmail",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "discord",
    "name": "Discord",
    "category": "communication",
    "description": "Read channels, send messages, manage threads, and inspect servers through a Discord bot.",
    "transport": "http",
    "icon": "discord",
    "homepage": "https://discord.com/developers/applications",
    "popular": true
  },
  {
    "id": "outlook",
    "name": "Microsoft Outlook",
    "category": "communication",
    "description": "Read, search, draft and send emails through Microsoft Outlook.",
    "transport": "http",
    "icon": "microsoftoutlook",
    "homepage": "https://www.npmjs.com/package/microsoft-outlook-mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "resend",
    "name": "Resend",
    "category": "communication",
    "description": "Send transactional emails, inspect delivery logs and manage domains on Resend.",
    "transport": "http",
    "icon": "resend",
    "homepage": "https://resend.com/docs/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "intercom",
    "name": "Intercom",
    "category": "communication",
    "description": "Search customer conversations, contacts and help articles in Intercom.",
    "transport": "http",
    "icon": "intercom",
    "homepage": "https://developers.intercom.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "zendesk",
    "name": "Zendesk",
    "category": "communication",
    "description": "Read tickets, reply to customers and search your Zendesk help center.",
    "transport": "http",
    "icon": "zendesk",
    "homepage": "https://developer.zendesk.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "telegram",
    "name": "Telegram",
    "category": "communication",
    "description": "Send updates and interact with chats through a Telegram MCP gateway.",
    "transport": "http",
    "icon": "telegram",
    "homepage": "https://core.telegram.org/bots/api"
  },
  {
    "id": "whatsapp",
    "name": "WhatsApp",
    "category": "communication",
    "description": "Read and send WhatsApp messages through a hosted WhatsApp MCP bridge.",
    "transport": "http",
    "icon": "whatsapp",
    "homepage": "https://developers.facebook.com/docs/whatsapp"
  },
  {
    "id": "microsoft-teams",
    "name": "Microsoft Teams",
    "category": "communication",
    "description": "Read channel discussions and post updates to Microsoft Teams.",
    "transport": "http",
    "icon": "microsoftteams",
    "homepage": "https://learn.microsoft.com/microsoftteams/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "github",
    "name": "GitHub",
    "category": "developer",
    "description": "Repositories, issues, pull requests, code search and workflows on GitHub's hosted server.",
    "transport": "http",
    "icon": "github",
    "homepage": "https://github.com/github/github-mcp-server",
    "popular": true
  },
  {
    "id": "context7",
    "name": "Context7",
    "category": "developer",
    "description": "Current documentation and code examples for any library, so the agent stops guessing at APIs.",
    "transport": "http",
    "homepage": "https://github.com/upstash/context7",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gitlab",
    "name": "GitLab",
    "category": "developer",
    "description": "Projects, issues, merge requests and pipelines on GitLab.com or self-hosted GitLab.",
    "transport": "http",
    "icon": "gitlab",
    "homepage": "https://docs.gitlab.com/user/gitlab_duo/model_context_protocol/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "bitbucket",
    "name": "Bitbucket",
    "category": "developer",
    "description": "Browse repositories, inspect pull requests and review commits on Bitbucket.",
    "transport": "http",
    "icon": "bitbucket",
    "homepage": "https://www.atlassian.com/platform/remote-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "sentry",
    "name": "Sentry",
    "category": "developer",
    "description": "Inspect issues, stack traces, releases and error trends in Sentry.",
    "transport": "http",
    "icon": "sentry",
    "homepage": "https://docs.sentry.io/product/sentry-mcp/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare",
    "name": "Cloudflare",
    "category": "developer",
    "description": "Manage Workers, KV, R2, D1 databases and DNS records on Cloudflare.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-docs",
    "name": "Cloudflare Docs",
    "category": "developer",
    "description": "Search up-to-date Cloudflare developer documentation directly from Cloudflare's server.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/"
  },
  {
    "id": "vercel",
    "name": "Vercel",
    "category": "developer",
    "description": "Inspect projects, deployments, domains and runtime logs on Vercel.",
    "transport": "http",
    "icon": "vercel",
    "homepage": "https://vercel.com/docs/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "netlify",
    "name": "Netlify",
    "category": "developer",
    "description": "Create and deploy sites, manage environment variables and read build logs on Netlify.",
    "transport": "http",
    "icon": "netlify",
    "homepage": "https://docs.netlify.com/welcome/build-with-ai/netlify-mcp-server/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "render",
    "name": "Render",
    "category": "developer",
    "description": "Inspect services, deployments, logs, and databases on Render's hosted MCP server.",
    "transport": "http",
    "icon": "render",
    "homepage": "https://render.com/docs/mcp-server"
  },
  {
    "id": "railway",
    "name": "Railway",
    "category": "developer",
    "description": "Inspect projects, services, deployments and variables on Railway.",
    "transport": "http",
    "icon": "railway",
    "homepage": "https://docs.railway.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "heroku",
    "name": "Heroku",
    "category": "developer",
    "description": "Manage Heroku apps, dynos, add-ons, config vars and logs.",
    "transport": "http",
    "icon": "heroku",
    "homepage": "https://github.com/heroku/heroku-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "browserbase",
    "name": "Browserbase",
    "category": "developer",
    "description": "Run cloud browser sessions for scraping, testing and web workflows on Browserbase.",
    "transport": "http",
    "homepage": "https://github.com/browserbase/mcp-server-browserbase",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "postman",
    "name": "Postman",
    "category": "developer",
    "description": "Browse workspaces, inspect API collections and run requests in Postman.",
    "transport": "http",
    "icon": "postman",
    "homepage": "https://learning.postman.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "prisma",
    "name": "Prisma",
    "category": "developer",
    "description": "Manage Prisma Postgres databases, inspect schemas and run migrations.",
    "transport": "http",
    "icon": "prisma",
    "homepage": "https://www.prisma.io/docs/orm/more/ai-tools/mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "convex",
    "name": "Convex",
    "category": "developer",
    "description": "Inspect tables, run queries and view function logs in a Convex deployment.",
    "transport": "http",
    "homepage": "https://docs.convex.dev/ai/convex-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "semgrep",
    "name": "Semgrep",
    "category": "developer",
    "description": "Run static security analysis and custom code rules with Semgrep.",
    "transport": "http",
    "icon": "semgrep",
    "homepage": "https://github.com/semgrep/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "firecrawl",
    "name": "Firecrawl",
    "category": "web",
    "description": "Scrape, crawl and extract structured data from any website cleanly for AI agents.",
    "transport": "http",
    "homepage": "https://github.com/mendableai/firecrawl-mcp-server",
    "popular": true,
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "exa",
    "name": "Exa Search",
    "category": "web",
    "description": "Neural web search, company research and live page content extraction via Exa.",
    "transport": "http",
    "homepage": "https://docs.exa.ai/reference/exa-mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "tavily",
    "name": "Tavily",
    "category": "web",
    "description": "Real-time web search and page extraction built specifically for AI agents.",
    "transport": "http",
    "homepage": "https://github.com/tavily-ai/tavily-mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "apify",
    "name": "Apify",
    "category": "web",
    "description": "Run thousands of Apify web scrapers and automation Actors on demand.",
    "transport": "http",
    "icon": "apify",
    "homepage": "https://mcp.apify.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "supabase",
    "name": "Supabase",
    "category": "data",
    "description": "Manage Supabase projects, run SQL queries, apply migrations and inspect logs.",
    "transport": "http",
    "icon": "supabase",
    "homepage": "https://supabase.com/docs/guides/getting-started/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "neon",
    "name": "Neon",
    "category": "data",
    "description": "Manage Neon serverless Postgres projects, branches and SQL queries.",
    "transport": "http",
    "homepage": "https://neon.tech/docs/ai/neon-mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "upstash",
    "name": "Upstash",
    "category": "data",
    "description": "Manage Upstash Redis databases, run commands and inspect usage.",
    "transport": "http",
    "icon": "upstash",
    "homepage": "https://github.com/upstash/mcp-server",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "planetscale",
    "name": "PlanetScale",
    "category": "data",
    "description": "Inspect PlanetScale databases, branches, schemas and deploy requests.",
    "transport": "http",
    "icon": "planetscale",
    "homepage": "https://planetscale.com/docs",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "clickhouse",
    "name": "ClickHouse",
    "category": "data",
    "description": "Run analytical SQL queries and inspect tables in ClickHouse.",
    "transport": "http",
    "icon": "clickhouse",
    "homepage": "https://github.com/ClickHouse/mcp-clickhouse",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "motherduck",
    "name": "MotherDuck",
    "category": "data",
    "description": "Query cloud MotherDuck and local DuckDB databases with SQL.",
    "transport": "http",
    "icon": "duckdb",
    "homepage": "https://github.com/motherduckdb/mcp-server-motherduck",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "posthog",
    "name": "PostHog",
    "category": "data",
    "description": "Query analytics insights, feature flags, errors and experiments in PostHog.",
    "transport": "http",
    "icon": "posthog",
    "homepage": "https://posthog.com/docs/model-context-protocol",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "amplitude",
    "name": "Amplitude",
    "category": "data",
    "description": "Explore product analytics charts, cohorts and user journeys on Amplitude.",
    "transport": "http",
    "homepage": "https://amplitude.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mixpanel",
    "name": "Mixpanel",
    "category": "data",
    "description": "Query events, funnels and retention metrics from Mixpanel.",
    "transport": "http",
    "icon": "mixpanel",
    "homepage": "https://developer.mixpanel.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "algolia",
    "name": "Algolia",
    "category": "data",
    "description": "Search Algolia indices, inspect settings and manage records.",
    "transport": "http",
    "icon": "algolia",
    "homepage": "https://www.algolia.com/doc/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "grafana",
    "name": "Grafana",
    "category": "ops",
    "description": "Dashboards, datasources, Prometheus and Loki queries, alerts and incidents, in Docker.",
    "transport": "http",
    "icon": "grafana",
    "homepage": "https://github.com/grafana/mcp-grafana",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "datadog",
    "name": "Datadog",
    "category": "ops",
    "description": "Query metrics, search logs, check monitors and inspect incidents in Datadog.",
    "transport": "http",
    "icon": "datadog",
    "homepage": "https://pypi.org/project/datadog-mcp/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "pagerduty",
    "name": "PagerDuty",
    "category": "ops",
    "description": "Inspect active incidents, on-call schedules, and services on PagerDuty.",
    "transport": "http",
    "icon": "pagerduty",
    "homepage": "https://developer.pagerduty.com/"
  },
  {
    "id": "digitalocean",
    "name": "DigitalOcean",
    "category": "ops",
    "description": "Manage Droplets, App Platform deployments, domains and databases on DigitalOcean.",
    "transport": "http",
    "icon": "digitalocean",
    "homepage": "https://github.com/digitalocean/mcp-digitalocean",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "vultr",
    "name": "Vultr",
    "category": "ops",
    "description": "Inspect instances, regions, firewalls and DNS zones on Vultr.",
    "transport": "http",
    "icon": "vultr",
    "homepage": "https://www.vultr.com/api/"
  },
  {
    "id": "newrelic",
    "name": "New Relic",
    "category": "ops",
    "description": "Run NRQL queries, inspect entities and review alerts in New Relic.",
    "transport": "http",
    "icon": "newrelic",
    "homepage": "https://docs.newrelic.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "honeycomb",
    "name": "Honeycomb",
    "category": "ops",
    "description": "Query distributed traces, datasets, triggers and SLOs on Honeycomb.",
    "transport": "http",
    "icon": "honeycomb",
    "homepage": "https://docs.honeycomb.io/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "betterstack",
    "name": "Better Stack",
    "category": "ops",
    "description": "Check uptime monitors, incidents and status pages on Better Stack.",
    "transport": "http",
    "homepage": "https://betterstack.com/docs/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "virustotal",
    "name": "VirusTotal",
    "category": "ops",
    "description": "Analyze suspicious URLs, domains, IPs and file hashes through VirusTotal.",
    "transport": "http",
    "icon": "virustotal",
    "homepage": "https://www.virustotal.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "hubspot",
    "name": "HubSpot",
    "category": "sales",
    "description": "Search and update contacts, companies, deals and engagements in HubSpot CRM.",
    "transport": "http",
    "icon": "hubspot",
    "homepage": "https://developers.hubspot.com/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "salesforce",
    "name": "Salesforce",
    "category": "sales",
    "description": "Query records, update opportunities and inspect accounts in Salesforce.",
    "transport": "http",
    "icon": "salesforce",
    "homepage": "https://developer.salesforce.com/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "attio",
    "name": "Attio",
    "category": "sales",
    "description": "Query people, companies, deals and lists in Attio CRM.",
    "transport": "http",
    "homepage": "https://docs.attio.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "pandadoc",
    "name": "PandaDoc",
    "category": "sales",
    "description": "Inspect templates, draft proposals and check signature status in PandaDoc.",
    "transport": "http",
    "homepage": "https://developers.pandadoc.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "typeform",
    "name": "Typeform",
    "category": "sales",
    "description": "List forms, inspect responses and create Typeform surveys.",
    "transport": "http",
    "icon": "typeform",
    "homepage": "https://www.typeform.com/developers/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "tally",
    "name": "Tally",
    "category": "sales",
    "description": "Browse forms and read form submissions from Tally.",
    "transport": "http",
    "homepage": "https://tally.so/help/developer-resources",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "webflow",
    "name": "Webflow",
    "category": "marketing",
    "description": "Manage Webflow sites, CMS collections, items and publishing.",
    "transport": "http",
    "icon": "webflow",
    "homepage": "https://developers.webflow.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "sanity",
    "name": "Sanity",
    "category": "marketing",
    "description": "Query content with GROQ, edit documents and manage releases in Sanity.",
    "transport": "http",
    "icon": "sanity",
    "homepage": "https://www.sanity.io/docs/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "contentful",
    "name": "Contentful",
    "category": "marketing",
    "description": "Read, create and publish entries and content types in Contentful.",
    "transport": "http",
    "icon": "contentful",
    "homepage": "https://www.contentful.com/developers/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "wordpress",
    "name": "WordPress",
    "category": "marketing",
    "description": "Connect to a WordPress site exposing an MCP endpoint to manage posts and pages.",
    "transport": "http",
    "icon": "wordpress",
    "homepage": "https://developer.wordpress.org/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "ahrefs",
    "name": "Ahrefs",
    "category": "marketing",
    "description": "Check domain ratings, backlinks, keywords and organic traffic on Ahrefs' hosted server.",
    "transport": "http",
    "homepage": "https://ahrefs.com/api",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "semrush",
    "name": "Semrush",
    "category": "marketing",
    "description": "Pull domain overview metrics and keyword data from Semrush.",
    "transport": "http",
    "icon": "semrush",
    "homepage": "https://developer.semrush.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mailchimp",
    "name": "Mailchimp",
    "category": "marketing",
    "description": "Manage audiences, tags and email campaigns in Mailchimp.",
    "transport": "http",
    "icon": "mailchimp",
    "homepage": "https://mailchimp.com/developer/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "klaviyo",
    "name": "Klaviyo",
    "category": "marketing",
    "description": "Inspect profiles, lists, metrics and campaigns in Klaviyo.",
    "transport": "http",
    "icon": "klaviyo",
    "homepage": "https://developers.klaviyo.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "brevo",
    "name": "Brevo",
    "category": "marketing",
    "description": "Manage contacts, lists and transactional or marketing emails in Brevo.",
    "transport": "http",
    "icon": "brevo",
    "homepage": "https://developers.brevo.com/"
  },
  {
    "id": "buffer",
    "name": "Buffer",
    "category": "marketing",
    "description": "Draft, schedule and review social media posts across connected Buffer channels.",
    "transport": "http",
    "icon": "buffer",
    "homepage": "https://buffer.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "stripe",
    "name": "Stripe",
    "category": "finance",
    "description": "Look up customers, invoices, subscriptions, refunds and payment links in Stripe.",
    "transport": "http",
    "icon": "stripe",
    "homepage": "https://docs.stripe.com/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "paypal",
    "name": "PayPal",
    "category": "finance",
    "description": "Create invoices, check orders and manage transactions via PayPal's official server.",
    "transport": "http",
    "icon": "paypal",
    "homepage": "https://mcp.paypal.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "square",
    "name": "Square",
    "category": "finance",
    "description": "Inspect payments, catalog items, customers and orders in Square.",
    "transport": "http",
    "icon": "square",
    "homepage": "https://developer.squareup.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "paddle",
    "name": "Paddle",
    "category": "finance",
    "description": "Inspect products, prices, subscriptions and transactions in Paddle.",
    "transport": "http",
    "icon": "paddle",
    "homepage": "https://developer.paddle.com/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "quickbooks",
    "name": "QuickBooks Online",
    "category": "finance",
    "description": "Inspect invoices, bills, customers and financial reports in QuickBooks Online.",
    "transport": "http",
    "icon": "quickbooks",
    "homepage": "https://developer.intuit.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "xero",
    "name": "Xero",
    "category": "finance",
    "description": "Query invoices, contacts, accounts and profit-and-loss reports in Xero.",
    "transport": "http",
    "icon": "xero",
    "homepage": "https://developer.xero.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "plaid",
    "name": "Plaid",
    "category": "finance",
    "description": "Check bank balances, transactions and financial institutions via Plaid.",
    "transport": "http",
    "homepage": "https://plaid.com/docs/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "coingecko",
    "name": "CoinGecko",
    "category": "finance",
    "description": "Look up live cryptocurrency prices, market caps, trends and historical charts.",
    "transport": "http",
    "homepage": "https://docs.coingecko.com/",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "figma",
    "name": "Figma",
    "category": "design",
    "description": "Read Figma files, frames, styles and layout context directly for UI implementation.",
    "transport": "http",
    "icon": "figma",
    "homepage": "https://help.figma.com/hc/en-us/articles/32132100833559",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "figma-remote",
    "name": "Figma (Hosted)",
    "category": "design",
    "description": "Figma's official hosted MCP server for design specs and Code Connect.",
    "transport": "http",
    "icon": "figma",
    "homepage": "https://help.figma.com/hc/en-us/articles/32132100833559",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "canva",
    "name": "Canva",
    "category": "design",
    "description": "Search designs, inspect assets and work with Canva projects.",
    "transport": "http",
    "icon": "canva",
    "homepage": "https://www.canva.dev/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudinary",
    "name": "Cloudinary",
    "category": "design",
    "description": "Manage media assets, upload files and build image or video transformations on Cloudinary.",
    "transport": "http",
    "icon": "cloudinary",
    "homepage": "https://cloudinary.com/documentation",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "replicate",
    "name": "Replicate",
    "category": "design",
    "description": "Run open-source image, video and audio generation models on Replicate.",
    "transport": "http",
    "icon": "replicate",
    "homepage": "https://replicate.com/docs",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mermaid",
    "name": "Mermaid",
    "category": "design",
    "description": "Render Mermaid diagrams into PNG and SVG graphics directly.",
    "transport": "http",
    "icon": "mermaid",
    "homepage": "https://www.npmjs.com/package/mcp-server-mermaid",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "zapier",
    "name": "Zapier",
    "category": "ai",
    "description": "Connect to thousands of apps and trigger Zapier actions from one MCP endpoint.",
    "transport": "http",
    "icon": "zapier",
    "homepage": "https://zapier.com/mcp",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "composio",
    "name": "Composio",
    "category": "ai",
    "description": "Access hundreds of managed SaaS integrations (Gmail, Calendar, CRM, Docs) through Composio.",
    "transport": "http",
    "homepage": "https://composio.dev/",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "huggingface",
    "name": "Hugging Face",
    "category": "ai",
    "description": "Search models, datasets, Spaces and papers on Hugging Face Hub.",
    "transport": "http",
    "icon": "huggingface",
    "homepage": "https://huggingface.co/mcp",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mem0",
    "name": "Mem0",
    "category": "ai",
    "description": "Store and search long-term memories across sessions on Mem0 Cloud.",
    "transport": "http",
    "homepage": "https://docs.mem0.ai/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "langfuse",
    "name": "Langfuse",
    "category": "ai",
    "description": "Search Langfuse documentation and guides on Langfuse's hosted MCP server.",
    "transport": "http",
    "icon": "langfuse",
    "homepage": "https://langfuse.com/docs",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "miro",
    "name": "Miro",
    "category": "productivity",
    "description": "Read boards, sticky notes, diagrams, and collaborate on Miro workspaces.",
    "transport": "http",
    "icon": "miro",
    "homepage": "https://miro.com",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "make",
    "name": "Make",
    "category": "ai",
    "description": "Trigger Make scenarios and automate workflows across thousands of apps.",
    "transport": "http",
    "icon": "make",
    "homepage": "https://www.make.com",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "ramp",
    "name": "Ramp",
    "category": "finance",
    "description": "Review corporate card spend, receipts, vendors, and reimbursements in Ramp.",
    "transport": "http",
    "icon": "ramp",
    "homepage": "https://ramp.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "calcom",
    "name": "Cal.com",
    "category": "productivity",
    "description": "Manage Cal.com event types, availability, and bookings.",
    "transport": "http",
    "icon": "caldotcom",
    "homepage": "https://cal.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "wix",
    "name": "Wix",
    "category": "marketing",
    "description": "Manage Wix sites, CMS collections, store orders, and contacts.",
    "transport": "http",
    "icon": "wix",
    "homepage": "https://www.wix.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "framer",
    "name": "Framer",
    "category": "design",
    "description": "Inspect and edit Framer projects, CMS items, and published sites.",
    "transport": "http",
    "icon": "framer",
    "homepage": "https://www.framer.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "buildkite",
    "name": "Buildkite",
    "category": "developer",
    "description": "Inspect Buildkite pipelines, builds, job logs, and test failures.",
    "transport": "http",
    "icon": "buildkite",
    "homepage": "https://buildkite.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "granola",
    "name": "Granola",
    "category": "productivity",
    "description": "Search meeting notes, transcripts, and action items captured in Granola.",
    "transport": "http",
    "icon": "granola",
    "homepage": "https://www.granola.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gamma",
    "name": "Gamma",
    "category": "design",
    "description": "Generate and update presentations, docs, and webpages with Gamma.",
    "transport": "http",
    "icon": "gamma",
    "homepage": "https://gamma.app",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "coda",
    "name": "Coda",
    "category": "productivity",
    "description": "Read and update Coda docs, pages, tables, and formulas.",
    "transport": "http",
    "icon": "coda",
    "homepage": "https://coda.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "close",
    "name": "Close CRM",
    "category": "sales",
    "description": "Search leads, deals, calls, and email sequences in Close CRM.",
    "transport": "http",
    "icon": "close",
    "homepage": "https://www.close.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gong",
    "name": "Gong",
    "category": "sales",
    "description": "Query Gong sales calls, transcripts, and deal insights.",
    "transport": "http",
    "icon": "gong",
    "homepage": "https://www.gong.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "shortcut",
    "name": "Shortcut",
    "category": "productivity",
    "description": "Create and track Shortcut stories, epics, iterations, and workflows.",
    "transport": "http",
    "icon": "shortcut",
    "homepage": "https://www.shortcut.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "basecamp",
    "name": "Basecamp",
    "category": "productivity",
    "description": "Manage Basecamp projects, to-dos, messages, and schedules.",
    "transport": "http",
    "icon": "basecamp",
    "homepage": "https://basecamp.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "apollo",
    "name": "Apollo",
    "category": "sales",
    "description": "Enrich leads, search B2B contacts, and manage Apollo sequences.",
    "transport": "http",
    "icon": "apollo",
    "homepage": "https://www.apollo.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "clerk",
    "name": "Clerk",
    "category": "developer",
    "description": "Inspect Clerk users, organizations, sessions, and auth configuration.",
    "transport": "http",
    "icon": "clerk",
    "homepage": "https://clerk.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "workos",
    "name": "WorkOS",
    "category": "developer",
    "description": "Manage WorkOS enterprise SSO, Directory Sync, and user management.",
    "transport": "http",
    "icon": "workos",
    "homepage": "https://workos.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "stytch",
    "name": "Stytch",
    "category": "developer",
    "description": "Manage Stytch authentication projects, users, and sessions.",
    "transport": "http",
    "icon": "stytch",
    "homepage": "https://stytch.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-workers",
    "name": "Cloudflare Workers",
    "category": "developer",
    "description": "Manage Cloudflare Workers, KV namespaces, R2 buckets, and D1 databases.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/workers/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-builds",
    "name": "Cloudflare Builds",
    "category": "developer",
    "description": "Inspect Cloudflare Workers Builds deployments and build logs.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/workers/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-radar",
    "name": "Cloudflare Radar",
    "category": "ops",
    "description": "Query global internet traffic, BGP, DNS, and security trends on Cloudflare Radar.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://radar.cloudflare.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-browser",
    "name": "Cloudflare Browser",
    "category": "web",
    "description": "Render web pages, capture screenshots, and extract markdown with Cloudflare Browser Rendering.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/browser-rendering/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-dns",
    "name": "Cloudflare DNS",
    "category": "ops",
    "description": "Analyze DNS query volume, response codes, and latency across Cloudflare zones.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/dns/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-audit",
    "name": "Cloudflare Audit Logs",
    "category": "ops",
    "description": "Review Cloudflare account activity and configuration audit logs.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-ai-gateway",
    "name": "Cloudflare AI Gateway",
    "category": "ai",
    "description": "Inspect prompts, latency, caching, and usage logs in Cloudflare AI Gateway.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/ai-gateway/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-autorag",
    "name": "Cloudflare AutoRAG",
    "category": "ai",
    "description": "Search and query indexed documents in Cloudflare AutoRAG pipelines.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/autorag/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-graphql",
    "name": "Cloudflare GraphQL",
    "category": "data",
    "description": "Query Cloudflare Analytics GraphQL API for traffic, firewall, and Workers metrics.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/analytics/graphql-api/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-containers",
    "name": "Cloudflare Containers",
    "category": "ops",
    "description": "Manage and inspect Cloudflare Containers workloads and logs.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "deepwiki",
    "name": "DeepWiki",
    "category": "developer",
    "description": "Read architecture docs and ask questions about any public GitHub repository via DeepWiki.",
    "transport": "http",
    "icon": "deepwiki",
    "homepage": "https://deepwiki.com",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "aws-knowledge",
    "name": "AWS Knowledge",
    "category": "ops",
    "description": "Search official AWS documentation, API references, and architectural guidance.",
    "transport": "http",
    "icon": "aws",
    "homepage": "https://aws.amazon.com",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "microsoft-learn",
    "name": "Microsoft Learn",
    "category": "developer",
    "description": "Search official Microsoft Learn documentation for Azure, .NET, TypeScript, and Microsoft 365.",
    "transport": "http",
    "icon": "microsoftlearn",
    "homepage": "https://learn.microsoft.com",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "fireflies",
    "name": "Fireflies.ai",
    "category": "productivity",
    "description": "Search meeting transcripts, summaries, and action items in Fireflies.ai.",
    "transport": "http",
    "icon": "fireflies",
    "homepage": "https://fireflies.ai",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "otter",
    "name": "Otter.ai",
    "category": "productivity",
    "description": "Read meeting notes, transcripts, and action items captured in Otter.ai.",
    "transport": "http",
    "icon": "otter",
    "homepage": "https://otter.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "productboard",
    "name": "Productboard",
    "category": "productivity",
    "description": "Manage Productboard features, customer insights, and roadmap items.",
    "transport": "http",
    "icon": "productboard",
    "homepage": "https://www.productboard.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "fibery",
    "name": "Fibery",
    "category": "productivity",
    "description": "Query and update Fibery workspaces, entities, docs, and product specs.",
    "transport": "http",
    "icon": "fibery",
    "homepage": "https://fibery.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "teamwork",
    "name": "Teamwork",
    "category": "productivity",
    "description": "Manage Teamwork projects, tasks, milestones, and time logs.",
    "transport": "http",
    "icon": "teamwork",
    "homepage": "https://www.teamwork.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "whimsical",
    "name": "Whimsical",
    "category": "design",
    "description": "Create and read Whimsical flowcharts, wireframes, mind maps, and docs.",
    "transport": "http",
    "icon": "whimsical",
    "homepage": "https://whimsical.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "lucid",
    "name": "Lucid",
    "category": "design",
    "description": "Search and inspect Lucidchart diagrams and Lucidspark boards.",
    "transport": "http",
    "icon": "lucid",
    "homepage": "https://lucid.co",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gitbook",
    "name": "GitBook",
    "category": "productivity",
    "description": "Search and manage GitBook spaces, pages, and documentation sites.",
    "transport": "http",
    "icon": "gitbook",
    "homepage": "https://www.gitbook.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mintlify",
    "name": "Mintlify",
    "category": "developer",
    "description": "Search and manage Mintlify documentation projects and guides.",
    "transport": "http",
    "icon": "mintlify",
    "homepage": "https://mintlify.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "sharepoint",
    "name": "Microsoft SharePoint",
    "category": "files",
    "description": "Search and read SharePoint sites, document libraries, and lists.",
    "transport": "http",
    "icon": "sharepoint",
    "homepage": "https://www.microsoft.com/microsoft-365/sharepoint",
    "popular": true,
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "fillout",
    "name": "Fillout",
    "category": "productivity",
    "description": "Create forms and query form submissions in Fillout.",
    "transport": "http",
    "icon": "fillout",
    "homepage": "https://www.fillout.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "jotform",
    "name": "Jotform",
    "category": "productivity",
    "description": "Inspect Jotform forms, fields, and recent submissions.",
    "transport": "http",
    "icon": "jotform",
    "homepage": "https://www.jotform.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "surveymonkey",
    "name": "SurveyMonkey",
    "category": "marketing",
    "description": "Read SurveyMonkey surveys, responses, and analytics.",
    "transport": "http",
    "icon": "surveymonkey",
    "homepage": "https://www.surveymonkey.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "incidentio",
    "name": "incident.io",
    "category": "ops",
    "description": "Manage incident.io incidents, follow-ups, on-call schedules, and postmortems.",
    "transport": "http",
    "icon": "incidentio",
    "homepage": "https://incident.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "rootly",
    "name": "Rootly",
    "category": "ops",
    "description": "Triage incidents, runbooks, alerts, and retrospectives in Rootly.",
    "transport": "http",
    "icon": "rootly",
    "homepage": "https://rootly.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "axiom",
    "name": "Axiom",
    "category": "ops",
    "description": "Query logs, traces, and datasets across Axiom with APL.",
    "transport": "http",
    "icon": "axiom",
    "homepage": "https://axiom.co",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "launchdarkly",
    "name": "LaunchDarkly",
    "category": "developer",
    "description": "Inspect and manage LaunchDarkly feature flags, environments, and rollouts.",
    "transport": "http",
    "icon": "launchdarkly",
    "homepage": "https://launchdarkly.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "vanta",
    "name": "Vanta",
    "category": "ops",
    "description": "Check Vanta security tests, compliance controls, vulnerabilities, and integrations.",
    "transport": "http",
    "icon": "vanta",
    "homepage": "https://www.vanta.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "drata",
    "name": "Drata",
    "category": "ops",
    "description": "Monitor Drata compliance controls, evidence, and security posture.",
    "transport": "http",
    "icon": "drata",
    "homepage": "https://drata.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-logpush",
    "name": "Cloudflare Logpush",
    "category": "ops",
    "description": "Inspect Cloudflare Logpush jobs, destinations, and delivery health.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/logs/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-casb",
    "name": "Cloudflare CASB",
    "category": "ops",
    "description": "Review SaaS security findings and integrations in Cloudflare CASB.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/cloudflare-one/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cloudflare-dex",
    "name": "Cloudflare DEX",
    "category": "ops",
    "description": "Analyze endpoint connectivity and performance in Cloudflare Digital Experience Monitoring.",
    "transport": "http",
    "icon": "cloudflare",
    "homepage": "https://developers.cloudflare.com/cloudflare-one/",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "helpscout",
    "name": "Help Scout",
    "category": "communication",
    "description": "Search conversations, customers, and Docs articles in Help Scout.",
    "transport": "http",
    "icon": "helpscout",
    "homepage": "https://www.helpscout.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "gorgias",
    "name": "Gorgias",
    "category": "communication",
    "description": "Review and respond to ecommerce support tickets in Gorgias.",
    "transport": "http",
    "icon": "gorgias",
    "homepage": "https://www.gorgias.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "folk",
    "name": "Folk CRM",
    "category": "sales",
    "description": "Search people, companies, pipelines, and notes in Folk CRM.",
    "transport": "http",
    "icon": "folk",
    "homepage": "https://www.folk.app",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "salesloft",
    "name": "Salesloft",
    "category": "sales",
    "description": "Manage Salesloft cadences, accounts, calls, and pipeline activity.",
    "transport": "http",
    "icon": "salesloft",
    "homepage": "https://www.salesloft.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "zoominfo",
    "name": "ZoomInfo",
    "category": "sales",
    "description": "Search B2B contacts, company profiles, and intent signals in ZoomInfo.",
    "transport": "http",
    "icon": "zoominfo",
    "homepage": "https://www.zoominfo.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "instantly",
    "name": "Instantly",
    "category": "sales",
    "description": "Manage cold email campaigns, leads, and inbox analytics in Instantly.",
    "transport": "http",
    "icon": "instantly",
    "homepage": "https://instantly.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "smartlead",
    "name": "Smartlead",
    "category": "sales",
    "description": "Manage Smartlead outbound campaigns, sequences, and replies.",
    "transport": "http",
    "icon": "smartlead",
    "homepage": "https://www.smartlead.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "greenhouse",
    "name": "Greenhouse",
    "category": "productivity",
    "description": "Search jobs, candidates, applications, and scorecards in Greenhouse.",
    "transport": "http",
    "icon": "greenhouse",
    "homepage": "https://www.greenhouse.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "customerio",
    "name": "Customer.io",
    "category": "marketing",
    "description": "Inspect segments, campaigns, and messaging journeys in Customer.io.",
    "transport": "http",
    "icon": "customerio",
    "homepage": "https://customer.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "braze",
    "name": "Braze",
    "category": "marketing",
    "description": "Query Braze campaigns, canvases, segments, and customer engagement metrics.",
    "transport": "http",
    "icon": "braze",
    "homepage": "https://www.braze.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "beehiiv",
    "name": "beehiiv",
    "category": "marketing",
    "description": "Manage beehiiv newsletters, posts, subscribers, and growth analytics.",
    "transport": "http",
    "icon": "beehiiv",
    "homepage": "https://www.beehiiv.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "typefully",
    "name": "Typefully",
    "category": "marketing",
    "description": "Draft, schedule, and review posts and threads in Typefully.",
    "transport": "http",
    "icon": "typefully",
    "homepage": "https://typefully.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "sproutsocial",
    "name": "Sprout Social",
    "category": "marketing",
    "description": "Inspect social messages, publishing calendars, and analytics in Sprout Social.",
    "transport": "http",
    "icon": "sproutsocial",
    "homepage": "https://sproutsocial.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "storyblok",
    "name": "Storyblok",
    "category": "marketing",
    "description": "Manage Storyblok stories, components, assets, and spaces.",
    "transport": "http",
    "icon": "storyblok",
    "homepage": "https://www.storyblok.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "prismic",
    "name": "Prismic",
    "category": "marketing",
    "description": "Query and manage Prismic documents, slices, and repositories.",
    "transport": "http",
    "icon": "prismic",
    "homepage": "https://prismic.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "hashnode",
    "name": "Hashnode",
    "category": "marketing",
    "description": "Create and manage Hashnode blog publications, drafts, and posts.",
    "transport": "http",
    "icon": "hashnode",
    "homepage": "https://hashnode.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "producthunt",
    "name": "Product Hunt",
    "category": "marketing",
    "description": "Search Product Hunt launches, makers, topics, and daily rankings.",
    "transport": "http",
    "icon": "producthunt",
    "homepage": "https://www.producthunt.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "vimeo",
    "name": "Vimeo",
    "category": "design",
    "description": "Manage Vimeo videos, folders, transcripts, and viewer analytics.",
    "transport": "http",
    "icon": "vimeo",
    "homepage": "https://vimeo.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mux",
    "name": "Mux",
    "category": "developer",
    "description": "Manage Mux video assets, live streams, playback IDs, and QoE metrics.",
    "transport": "http",
    "icon": "mux",
    "homepage": "https://www.mux.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "heygen",
    "name": "HeyGen",
    "category": "design",
    "description": "Generate and manage AI avatar videos and translations in HeyGen.",
    "transport": "http",
    "icon": "heygen",
    "homepage": "https://www.heygen.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "spline",
    "name": "Spline",
    "category": "design",
    "description": "Inspect and collaborate on 3D scenes and design assets in Spline.",
    "transport": "http",
    "icon": "spline",
    "homepage": "https://spline.design",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "lottiefiles",
    "name": "LottieFiles",
    "category": "design",
    "description": "Search and manage Lottie animations and workspaces in LottieFiles.",
    "transport": "http",
    "icon": "lottiefiles",
    "homepage": "https://lottiefiles.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "mercury",
    "name": "Mercury",
    "category": "finance",
    "description": "Review Mercury bank accounts, balances, transactions, and cards.",
    "transport": "http",
    "icon": "mercury",
    "homepage": "https://mercury.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "expensify",
    "name": "Expensify",
    "category": "finance",
    "description": "Review expenses, receipts, policies, and reports in Expensify.",
    "transport": "http",
    "icon": "expensify",
    "homepage": "https://www.expensify.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "recurly",
    "name": "Recurly",
    "category": "finance",
    "description": "Inspect subscriptions, invoices, plans, and revenue metrics in Recurly.",
    "transport": "http",
    "icon": "recurly",
    "homepage": "https://recurly.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "whop",
    "name": "Whop",
    "category": "finance",
    "description": "Manage Whop products, memberships, payments, and customer access.",
    "transport": "http",
    "icon": "whop",
    "homepage": "https://whop.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "retool",
    "name": "Retool",
    "category": "developer",
    "description": "Inspect and interact with Retool apps, workflows, and resources.",
    "transport": "http",
    "icon": "retool",
    "homepage": "https://retool.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "lovable",
    "name": "Lovable",
    "category": "developer",
    "description": "Manage Lovable projects, previews, and generated apps.",
    "transport": "http",
    "icon": "lovable",
    "homepage": "https://lovable.dev",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "replit",
    "name": "Replit",
    "category": "developer",
    "description": "Inspect Repls, deployments, and cloud workspaces in Replit.",
    "transport": "http",
    "icon": "replit",
    "homepage": "https://replit.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "expo",
    "name": "Expo",
    "category": "developer",
    "description": "Manage Expo EAS builds, updates, submissions, and React Native projects.",
    "transport": "http",
    "icon": "expo",
    "homepage": "https://expo.dev",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "appwrite",
    "name": "Appwrite",
    "category": "developer",
    "description": "Manage Appwrite databases, users, storage buckets, and cloud functions.",
    "transport": "http",
    "icon": "appwrite",
    "homepage": "https://appwrite.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "triggerdev",
    "name": "Trigger.dev",
    "category": "developer",
    "description": "Trigger background tasks, inspect runs, and debug logs in Trigger.dev.",
    "transport": "http",
    "icon": "triggerdev",
    "homepage": "https://trigger.dev",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "porter",
    "name": "Porter",
    "category": "ops",
    "description": "Inspect Porter Kubernetes clusters, apps, deployments, and logs.",
    "transport": "http",
    "icon": "porter",
    "homepage": "https://porter.run",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "browserstack",
    "name": "BrowserStack",
    "category": "developer",
    "description": "Inspect BrowserStack automated test sessions, screenshots, and device logs.",
    "transport": "http",
    "icon": "browserstack",
    "homepage": "https://www.browserstack.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "saucelabs",
    "name": "Sauce Labs",
    "category": "developer",
    "description": "Review Sauce Labs cross-browser tests, crash reports, and error traces.",
    "transport": "http",
    "icon": "saucelabs",
    "homepage": "https://saucelabs.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "lambdatest",
    "name": "LambdaTest",
    "category": "developer",
    "description": "Inspect LambdaTest browser test runs, logs, and screenshots.",
    "transport": "http",
    "icon": "lambdatest",
    "homepage": "https://www.lambdatest.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "linearb",
    "name": "LinearB",
    "category": "developer",
    "description": "Query engineering cycle time, PR metrics, and delivery insights in LinearB.",
    "transport": "http",
    "icon": "linearb",
    "homepage": "https://linearb.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "alchemy",
    "name": "Alchemy",
    "category": "developer",
    "description": "Query blockchain RPC data, NFTs, token balances, and webhooks via Alchemy.",
    "transport": "http",
    "icon": "alchemy",
    "homepage": "https://www.alchemy.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "braintrust",
    "name": "Braintrust",
    "category": "ai",
    "description": "Inspect Braintrust eval experiments, prompts, datasets, and LLM traces.",
    "transport": "http",
    "icon": "braintrust",
    "homepage": "https://www.braintrust.dev",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "fal",
    "name": "fal.ai",
    "category": "ai",
    "description": "Run fast generative image, video, and audio models on fal.ai.",
    "transport": "http",
    "icon": "fal",
    "homepage": "https://fal.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "assemblyai",
    "name": "AssemblyAI",
    "category": "ai",
    "description": "Transcribe audio and analyze speech with AssemblyAI.",
    "transport": "http",
    "icon": "assemblyai",
    "homepage": "https://www.assemblyai.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "cartesia",
    "name": "Cartesia",
    "category": "ai",
    "description": "Generate low-latency lifelike speech and manage voices with Cartesia.",
    "transport": "http",
    "icon": "cartesia",
    "homepage": "https://cartesia.ai",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "browserless",
    "name": "Browserless",
    "category": "web",
    "description": "Run headless browsers, scrape dynamic sites, and capture PDFs with Browserless.",
    "transport": "http",
    "icon": "browserless",
    "homepage": "https://www.browserless.io",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "brightdata",
    "name": "Bright Data",
    "category": "web",
    "description": "Unlock websites, search engines, and structured web datasets with Bright Data.",
    "transport": "http",
    "icon": "brightdata",
    "homepage": "https://brightdata.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "phantombuster",
    "name": "PhantomBuster",
    "category": "sales",
    "description": "Launch PhantomBuster lead-generation automations and fetch scraped results.",
    "transport": "http",
    "icon": "phantombuster",
    "homepage": "https://phantombuster.com",
    "auth": "oauth",
    "oneClick": true
  },
  {
    "id": "jina",
    "name": "Jina AI",
    "category": "web",
    "description": "Read web pages as clean markdown, search the web, and fetch citations via Jina AI.",
    "transport": "http",
    "icon": "jina",
    "homepage": "https://jina.ai",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "squarespace",
    "name": "Squarespace",
    "category": "marketing",
    "description": "Inspect Squarespace commerce, sites, and templates via Squarespace MCP.",
    "transport": "http",
    "icon": "squarespace",
    "homepage": "https://www.squarespace.com",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "bunny",
    "name": "Bunny.net",
    "category": "ops",
    "description": "Interact with Bunny.net edge CDN, storage zones, and DNS tools.",
    "transport": "http",
    "icon": "bunny",
    "homepage": "https://bunny.net",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "zeabur",
    "name": "Zeabur",
    "category": "developer",
    "description": "Deploy and inspect services and projects on Zeabur.",
    "transport": "http",
    "icon": "zeabur",
    "homepage": "https://zeabur.com",
    "auth": "none",
    "oneClick": true
  },
  {
    "id": "custom-http",
    "name": "Any remote server",
    "category": "other",
    "description": "A connector reached over HTTP at any URL you have, with a bearer token if it wants one.",
    "transport": "http"
  }
];

let extCache: WebsiteConnector[] | null = null;
let extPromise: Promise<WebsiteConnector[]> | null = null;

export function loadExtendedConnectors(): Promise<WebsiteConnector[]> {
  if (extCache) return Promise.resolve(extCache);
  if (extPromise) return extPromise;
  extPromise = fetch("/connectors-directory.json")
    .then((res) => (res.ok ? res.json() : []))
    .then((data) => {
      const list = Array.isArray(data)
        ? (data as WebsiteConnector[]).filter((item) => item && item.transport === "http")
        : [];
      extCache = list;
      return list;
    })
    .catch(() => {
      extPromise = null;
      return [];
    });
  return extPromise;
}
