"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Search01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import {
  CATEGORY_LABELS,
  CONNECTOR_CATEGORIES,
  CONNECTOR_STATS,
  FLAGSHIP_CONNECTORS,
  INITIAL_CATEGORY_COUNTS,
  loadExtendedConnectors,
  type WebsiteConnector,
} from "@/lib/connectors-data";
import { ConnectorMark } from "./connector-mark";
import { Container } from "./frame";
import { Icon } from "./icon";
import { Marquee } from "./marquee";

const INITIAL_BATCH = 48;
const PAGE_BATCH = 42;

const MARQUEE_ROW_1_IDS = [
  "gmail",
  "google-calendar",
  "google-drive",
  "slack",
  "notion",
  "linear",
  "figma",
  "stripe",
  "github",
  "jira",
  "hubspot",
  "salesforce",
  "airtable",
  "clickup",
  "asana",
  "canva",
  "supabase",
  "cloudflare",
];

const MARQUEE_ROW_2_IDS = [
  "outlook",
  "microsoft-teams",
  "sharepoint",
  "datadog",
  "grafana",
  "sentry",
  "vercel",
  "zapier",
  "make",
  "miro",
  "dropbox",
  "zoom",
  "quickbooks",
  "xero",
  "shopify",
  "discord",
  "paypal",
  "posthog",
];

const POPULAR_SHOWCASE_IDS = [
  "gmail",
  "google-calendar",
  "google-drive",
  "slack",
  "notion",
  "linear",
  "stripe",
  "figma",
  "hubspot",
  "salesforce",
  "jira",
  "cloudflare",
];

function OneClickBadge() {
  return (
    <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-medium text-accent">
      <Icon icon={SparklesIcon} size={11} strokeWidth={2} />
      <span>1-click</span>
    </span>
  );
}

function LogoTile({
  connector,
  size = 20,
  box = "h-10 w-10 rounded-xl",
}: {
  connector: WebsiteConnector;
  size?: number;
  box?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-line bg-panel ${box}`}
    >
      <ConnectorMark
        icon={connector.icon}
        id={connector.id}
        name={connector.name}
        iconUrl={connector.iconUrl}
        domain={connector.domain}
        size={size}
      />
    </span>
  );
}

function ConnectorCard({
  connector,
  onPick,
  spawnDelayMs,
}: {
  connector: WebsiteConnector;
  onPick: (c: WebsiteConnector) => void;
  spawnDelayMs?: number;
}) {
  const style =
    spawnDelayMs !== undefined
      ? ({ "--reveal-delay": `${spawnDelayMs}ms` } as CSSProperties)
      : undefined;

  return (
    <button
      type="button"
      onClick={() => onPick(connector)}
      style={style}
      className={`web-connector-card ${spawnDelayMs !== undefined ? "web-connector-spawn" : ""} group/c flex h-full flex-col rounded-2xl border border-line bg-bg p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/50`}
    >
      <div className="flex items-center gap-3">
        <LogoTile connector={connector} size={19} box="h-9 w-9 rounded-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14.5px] font-medium tracking-[-0.01em] text-fg">
              {connector.name}
            </h3>
            {connector.oneClick && <OneClickBadge />}
          </div>
          <p className="truncate text-[12px] text-subtle">
            {CATEGORY_LABELS[connector.category] || connector.category}
          </p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 flex-1 text-[13px] leading-[1.5] text-muted">
        {connector.description}
      </p>
    </button>
  );
}

export function ConnectorsDirectory() {
  const [extended, setExtended] = useState<WebsiteConnector[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const [selected, setSelected] = useState<WebsiteConnector | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    loadExtendedConnectors().then((list) => {
      if (active && list.length > 0) setExtended(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH);
  }, [query, category]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selected) {
        setSelected(null);
        return;
      }
      if (
        e.key === "/" &&
        !selected &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const flagshipById = useMemo(() => {
    const map = new Map<string, WebsiteConnector>();
    for (const item of FLAGSHIP_CONNECTORS) map.set(item.id, item);
    return map;
  }, []);

  const marqueeRow1 = useMemo(
    () => MARQUEE_ROW_1_IDS.map((id) => flagshipById.get(id)).filter(Boolean) as WebsiteConnector[],
    [flagshipById],
  );
  const marqueeRow2 = useMemo(
    () => MARQUEE_ROW_2_IDS.map((id) => flagshipById.get(id)).filter(Boolean) as WebsiteConnector[],
    [flagshipById],
  );
  const popularShowcase = useMemo(
    () => POPULAR_SHOWCASE_IDS.map((id) => flagshipById.get(id)).filter(Boolean) as WebsiteConnector[],
    [flagshipById],
  );

  const allConnectors = useMemo(() => {
    const sortedFlagship = [...FLAGSHIP_CONNECTORS].sort((a, b) => {
      const rank = (c: WebsiteConnector) =>
        c.popular && c.auth === "oauth"
          ? 4
          : c.auth === "oauth"
            ? 3
            : c.oneClick
              ? 2
              : 1;
      return rank(b) - rank(a);
    });
    return extended.length > 0 ? [...sortedFlagship, ...extended] : sortedFlagship;
  }, [extended]);

  const categoryCounts = useMemo(() => {
    if (extended.length === 0) return INITIAL_CATEGORY_COUNTS;
    const counts: Record<string, number> = {
      all: allConnectors.length,
      oauth: allConnectors.filter((c) => c.auth === "oauth").length,
    };
    for (const item of allConnectors) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [allConnectors, extended.length]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allConnectors.filter((c) => {
      if (category === "oauth" && c.auth !== "oauth") return false;
      if (category !== "all" && category !== "oauth" && c.category !== category) return false;
      if (!needle) return true;
      return (
        c.name.toLowerCase().includes(needle) ||
        c.description.toLowerCase().includes(needle) ||
        c.id.toLowerCase().includes(needle) ||
        (CATEGORY_LABELS[c.category] || c.category).toLowerCase().includes(needle) ||
        (c.domain ? c.domain.toLowerCase().includes(needle) : false)
      );
    });
  }, [allConnectors, category, query]);

  const visibleItems = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = filtered.length > visibleCount;

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    let rafId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (rafId) return;
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          setVisibleCount((prev) => Math.min(prev + PAGE_BATCH, filtered.length));
        });
      },
      { rootMargin: "0px 0px 420px 0px", threshold: 0 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasMore, visibleCount, filtered.length]);

  const displayedTotal =
    extended.length === 0 && !query.trim()
      ? categoryCounts[category] ?? filtered.length
      : filtered.length;

  return (
    <section aria-labelledby="connectors-title" className="relative">
      <Container className="border-x border-line bg-bg">
        {/* Hero */}
        <div className="border-b border-line px-5 pt-10 pb-12 sm:px-10 sm:pt-12 sm:pb-14 lg:px-12">
          <nav aria-label="Breadcrumb" className="text-[13.5px] text-muted">
            <ol className="flex items-center gap-2">
              <li>
                <a href="/" className="transition-colors hover:text-fg">
                  Home
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">Connectors</li>
            </ol>
          </nav>

          <h1
            id="connectors-title"
            className="mt-6 max-w-[980px] font-display text-[38px] leading-[1.04] font-medium tracking-[-0.035em] sm:text-[52px]"
          >
            <span className="block text-fg">
              {CONNECTOR_STATS.total.toLocaleString()} connectors, ready in one click.
            </span>
            <span className="block text-muted">
              Connect your everyday tools and let your agent do the work.
            </span>
          </h1>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="/desktop"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-[14.5px] font-medium text-bg transition-opacity hover:opacity-90"
            >
              <span>Download Desktop</span>
              <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
            </a>
            <a
              href="/cloud"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-bg px-5 text-[14.5px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel"
            >
              <span>Explore Acestes Cloud</span>
            </a>
            <a
              href="#all-connectors"
              className="inline-flex h-11 items-center px-3 text-[14px] text-muted transition-colors hover:text-fg"
            >
              Browse full list
            </a>
          </div>
        </div>

        {/* Metrics strip */}
        <div className="grid grid-cols-1 divide-y divide-line border-b border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-7 sm:px-10 lg:px-12">
            <div className="font-display text-[34px] leading-none font-medium tracking-[-0.03em] text-fg tabular-nums sm:text-[40px]">
              {CONNECTOR_STATS.total.toLocaleString()}+
            </div>
            <p className="mt-2 text-[14px] text-muted">Apps and tools built right into Acestes</p>
          </div>
          <div className="px-5 py-7 sm:px-10 lg:px-12">
            <div className="font-display text-[34px] leading-none font-medium tracking-[-0.03em] text-accent tabular-nums sm:text-[40px]">
              {CONNECTOR_STATS.oauth.toLocaleString()}+
            </div>
            <p className="mt-2 text-[14px] text-muted">1-click sign-in apps with automatic refresh</p>
          </div>
          <div className="px-5 py-7 sm:px-10 lg:px-12">
            <div className="font-display text-[34px] leading-none font-medium tracking-[-0.03em] text-fg tabular-nums sm:text-[40px]">
              {CONNECTOR_STATS.categories}
            </div>
            <p className="mt-2 text-[14px] text-muted">Categories across work, code, sales and ops</p>
          </div>
        </div>

        {/* Dual-row full-color live logo marquee */}
        <div className="space-y-3 border-b border-line bg-panel/40 py-8">
          <Marquee speed={56} repeat={2}>
            <div className="flex items-center gap-3 pr-3">
              {marqueeRow1.map((c) => (
                <button
                  key={`m1:${c.id}`}
                  type="button"
                  onClick={() => setSelected(c)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-line bg-bg py-2 pr-4 pl-2.5 text-[13.5px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-panel">
                    <ConnectorMark icon={c.icon} id={c.id} name={c.name} size={17} />
                  </span>
                  <span className="whitespace-nowrap">{c.name}</span>
                </button>
              ))}
            </div>
          </Marquee>

          <Marquee reverse speed={62} repeat={2}>
            <div className="flex items-center gap-3 pr-3">
              {marqueeRow2.map((c) => (
                <button
                  key={`m2:${c.id}`}
                  type="button"
                  onClick={() => setSelected(c)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-line bg-bg py-2 pr-4 pl-2.5 text-[13.5px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-panel">
                    <ConnectorMark icon={c.icon} id={c.id} name={c.name} size={17} />
                  </span>
                  <span className="whitespace-nowrap">{c.name}</span>
                </button>
              ))}
            </div>
          </Marquee>
        </div>

        {/* How 1-click connectors work */}
        <div className="grid grid-cols-1 divide-y divide-line border-b border-line md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="px-5 py-9 sm:px-10 lg:px-12">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-panel text-[12px] font-medium text-accent">
              1
            </span>
            <h2 className="mt-4 font-display text-[20px] font-medium tracking-[-0.02em] text-fg">
              Click Connect, click Allow
            </h2>
            <p className="mt-2 text-[14.5px] leading-[1.6] text-muted">
              Sign in straight on Gmail, Slack, Notion, Stripe, Linear, Cloudflare and 700+ more apps. No developer portals or keys to paste.
            </p>
          </div>
          <div className="px-5 py-9 sm:px-10 lg:px-12">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-panel text-[12px] font-medium text-accent">
              2
            </span>
            <h2 className="mt-4 font-display text-[20px] font-medium tracking-[-0.02em] text-fg">
              Your agent gets to work
            </h2>
            <p className="mt-2 text-[14.5px] leading-[1.6] text-muted">
              Ask in plain English to reply to mail, update CRM deals, check invoices, file issues or pull reports across every connected tool.
            </p>
          </div>
          <div className="px-5 py-9 sm:px-10 lg:px-12">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-panel text-[12px] font-medium text-accent">
              3
            </span>
            <h2 className="mt-4 font-display text-[20px] font-medium tracking-[-0.02em] text-fg">
              Stays signed in automatically
            </h2>
            <p className="mt-2 text-[14.5px] leading-[1.6] text-muted">
              Credentials are encrypted on your computer in Desktop or in your private Cloud vault, with sessions refreshed automatically.
            </p>
          </div>
        </div>

        {/* Popular 1-click showcase */}
        <div className="border-b border-line px-5 py-12 sm:px-10 sm:py-14 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[24px] font-medium tracking-[-0.025em] text-fg sm:text-[28px]">
                Popular 1-click connectors
              </h2>
              <p className="mt-1 text-[14.5px] text-muted">
                The tools teams connect first. Sign in once and start delegating.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCategory("oauth");
                setQuery("");
                document.getElementById("all-connectors")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent transition-opacity hover:opacity-80"
            >
              <span>See all {CONNECTOR_STATS.oauth.toLocaleString()} 1-click apps</span>
              <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
            </button>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {popularShowcase.map((c) => (
              <ConnectorCard key={`pop:${c.id}`} connector={c} onPick={setSelected} />
            ))}
          </div>
        </div>

        {/* Full searchable directory */}
        <div id="all-connectors" className="px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-[26px] font-medium tracking-[-0.025em] text-fg sm:text-[32px]">
                {category === "oauth"
                  ? "1-click sign-in connectors"
                  : category === "all"
                    ? "All connectors"
                    : CATEGORY_LABELS[category] || category}
              </h2>
              <p className="mt-1 text-[14.5px] text-muted tabular-nums">
                {displayedTotal.toLocaleString()}{" "}
                {displayedTotal === 1 ? "connector" : "connectors"} available
              </p>
            </div>

            <div className="relative w-full md:w-[340px]">
              <Icon
                icon={Search01Icon}
                size={16}
                strokeWidth={1.8}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${CONNECTOR_STATS.total.toLocaleString()} connectors...`}
                aria-label="Search connectors"
                className="h-11 w-full rounded-full border border-line bg-panel pr-10 pl-10 text-[14px] text-fg placeholder:text-subtle outline-none transition-colors focus:border-fg/35 focus:bg-bg"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-3 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-subtle transition-colors hover:bg-panel-2 hover:text-fg"
                >
                  <Icon icon={Cancel01Icon} size={13} strokeWidth={2} />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-3.5 hidden -translate-y-1/2 rounded border border-line px-1.5 py-0.5 text-[11px] text-subtle sm:inline-block"
                >
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Category pills */}
          <div
            role="radiogroup"
            aria-label="Filter connectors by category"
            className="mt-6 flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={category === "all"}
              onClick={() => setCategory("all")}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${
                category === "all"
                  ? "border-fg bg-fg text-bg"
                  : "border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
              }`}
            >
              <span>All</span>
              <span className="tabular-nums text-[12px] opacity-70">
                {(categoryCounts.all ?? CONNECTOR_STATS.total).toLocaleString()}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={category === "oauth"}
              onClick={() => setCategory("oauth")}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${
                category === "oauth"
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-accent/25 bg-accent/10 text-accent hover:bg-accent/15"
              }`}
            >
              <Icon icon={SparklesIcon} size={13} strokeWidth={2} />
              <span>1-click sign-in</span>
              <span className="tabular-nums text-[12px] opacity-80">
                {(categoryCounts.oauth ?? CONNECTOR_STATS.oauth).toLocaleString()}
              </span>
            </button>

            {CONNECTOR_CATEGORIES.map((cat) => {
              const count = categoryCounts[cat.id] || 0;
              if (count === 0) return null;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "border-fg bg-fg text-bg"
                      : "border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span className="tabular-nums text-[12px] opacity-70">
                    {count.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Directory grid with progressive infinite scroll */}
          {visibleItems.length > 0 ? (
            <div className="relative mt-7">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleItems.map((connector, index) => (
                  <ConnectorCard
                    key={connector.id}
                    connector={connector}
                    onPick={setSelected}
                    spawnDelayMs={
                      index >= INITIAL_BATCH
                        ? Math.min((index - INITIAL_BATCH) % PAGE_BATCH, 14) * 18
                        : undefined
                    }
                  />
                ))}
              </div>

              {hasMore && (
                <>
                  <div ref={sentinelRef} aria-hidden="true" className="h-2 w-full" />
                  <div className="web-connectors-veil" aria-hidden="true">
                    <div className="web-connectors-veil-blur" />
                    <div className="web-connectors-veil-scrim" />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-line bg-panel/40 px-6 py-14 text-center">
              <p className="text-[15px] font-medium text-fg">No connectors match "{query}"</p>
              <p className="mt-1 text-[13.5px] text-muted">
                Try another app name, or add any custom MCP server right inside Acestes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
                className="mt-4 inline-flex h-9 items-center rounded-full border border-line bg-bg px-4 text-[13.5px] font-medium text-fg transition-colors hover:border-fg/30"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      </Container>

      {/* Connector detail modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connector-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-line bg-bg p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <LogoTile connector={selected} size={26} box="h-12 w-12 rounded-2xl" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      id="connector-modal-title"
                      className="font-display text-[22px] font-medium tracking-[-0.02em] text-fg"
                    >
                      {selected.name}
                    </h3>
                    {selected.oneClick && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11.5px] font-medium text-accent">
                        <Icon icon={SparklesIcon} size={11} strokeWidth={2} />
                        <span>1-click sign-in</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-subtle">
                    {CATEGORY_LABELS[selected.category] || selected.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelected(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-fg/30 hover:text-fg"
              >
                <Icon icon={Cancel01Icon} size={15} strokeWidth={2} />
              </button>
            </div>

            <p className="mt-5 text-[15px] leading-[1.6] text-muted">{selected.description}</p>

            <div className="mt-5 rounded-xl border border-line bg-panel p-4 text-[13.5px] leading-[1.55] text-muted">
              {selected.auth === "oauth" ? (
                <p>
                  Open <span className="font-medium text-fg">Connectors</span> in Acestes, click{" "}
                  <span className="font-medium text-fg">{selected.name}</span>, and sign in on the
                  official consent screen. Your agent can use it immediately.
                </p>
              ) : selected.oneClick ? (
                <p>
                  Open <span className="font-medium text-fg">Connectors</span> in Acestes and enable{" "}
                  <span className="font-medium text-fg">{selected.name}</span> in one click with no
                  credentials required.
                </p>
              ) : (
                <p>
                  Open <span className="font-medium text-fg">Connectors</span> in Acestes Desktop or
                  Cloud to connect <span className="font-medium text-fg">{selected.name}</span> to
                  any agent in seconds.
                </p>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <a
                href="/desktop"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-fg px-4 text-[13.5px] font-medium text-bg transition-opacity hover:opacity-90"
              >
                <span>Get Acestes Desktop</span>
                <Icon icon={ArrowRight01Icon} size={14} strokeWidth={2} />
              </a>
              <a
                href="/cloud"
                className="inline-flex h-10 items-center rounded-full border border-line bg-bg px-4 text-[13.5px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel"
              >
                <span>Explore Cloud</span>
              </a>
              {selected.homepage && (
                <a
                  href={selected.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto inline-flex h-10 items-center gap-1 px-2 text-[13px] text-muted transition-colors hover:text-fg"
                >
                  <span>Website</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
