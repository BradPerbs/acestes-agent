"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Search01Icon,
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
import { localePath, type SiteLocale } from "@/lib/i18n";
import { ConnectorMark } from "./connector-mark";
import { Container } from "./frame";
import { Icon } from "./icon";

const INITIAL_BATCH = 48;
const PAGE_BATCH = 42;

const CONNECTOR_CATEGORY_ZH: Record<string, string> = {
  productivity: "效率办公",
  communication: "即时通讯",
  developer: "开发者",
  web: "网页与搜索",
  data: "数据分析",
  ops: "云与运维",
  sales: "销售与 CRM",
  marketing: "营销与内容",
  finance: "财务与账单",
  design: "设计与媒体",
  files: "文件与存储",
  ai: "AI 与自动化",
  other: "其他",
};

function LogoTile({
  connector,
  size = 18,
  box = "h-9 w-9 rounded-[10px]",
}: {
  connector: WebsiteConnector;
  size?: number;
  box?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-fg/[0.045] transition-colors duration-150 group-hover/c:bg-fg/[0.07] ${box}`}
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
      className={`web-connector-card ${spawnDelayMs !== undefined ? "web-connector-spawn" : ""} group/c flex h-full flex-col rounded-2xl p-3.5 text-left transition-colors duration-150 hover:bg-panel/85 dark:hover:bg-panel/70`}
    >
      <div className="flex items-center gap-3">
        <LogoTile connector={connector} size={18} box="h-9 w-9 rounded-[10px]" />
        <h3 className="min-w-0 truncate text-[14.5px] font-medium tracking-[-0.015em] text-fg">
          {connector.name}
        </h3>
      </div>

      <p className="mt-2.5 line-clamp-2 flex-1 text-[13px] leading-[1.55] text-muted">
        {connector.description}
      </p>
    </button>
  );
}

export function ConnectorsDirectory({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const categoryLabel = (id: string) =>
    zh ? (CONNECTOR_CATEGORY_ZH[id] ?? CATEGORY_LABELS[id] ?? id) : (CATEGORY_LABELS[id] ?? id);
  const [extended, setExtended] = useState<WebsiteConnector[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const [selected, setSelected] = useState<WebsiteConnector | null>(null);
  const [showVeil, setShowVeil] = useState(false);
  const [catFade, setCatFade] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: true,
  });
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const catScrollRef = useRef<HTMLDivElement>(null);

  const updateCatFade = useCallback(() => {
    const el = catScrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCatFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateCatFade();
    window.addEventListener("resize", updateCatFade, { passive: true });
    return () => window.removeEventListener("resize", updateCatFade);
  }, [updateCatFade, extended.length]);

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

  useEffect(() => {
    let rafId = 0;
    const measure = () => {
      rafId = 0;
      const el = gridRef.current;
      if (!el || visibleItems.length === 0) {
        setShowVeil(false);
        return;
      }
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const next = rect.top < vh && rect.bottom > vh + 16;
      setShowVeil((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visibleItems.length, query, category]);

  const catMaskClass =
    catFade.left && catFade.right
      ? "web-cat-fade-both"
      : catFade.right
        ? "web-cat-fade-right"
        : catFade.left
          ? "web-cat-fade-left"
          : "";

  return (
    <section aria-labelledby="connectors-title" className="relative">
      <Container>
        {/* Minimal header + borderless search */}
        <div className="pt-10 pb-6 sm:pt-14 sm:pb-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <h1
                id="connectors-title"
                className="font-display text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-fg sm:text-[42px]"
              >
                {zh ? "连接器" : "Connectors"}
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">
                {zh
                  ? `${CONNECTOR_STATS.total.toLocaleString()} 款应用，一键连接你的智能体。`
                  : `${CONNECTOR_STATS.total.toLocaleString()} apps ready to connect in one click.`}
              </p>
            </div>

            <div className="relative w-full md:w-[300px]">
              <Icon
                icon={Search01Icon}
                size={14.5}
                strokeWidth={1.8}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  zh
                    ? `搜索 ${CONNECTOR_STATS.total.toLocaleString()} 款应用...`
                    : `Search ${CONNECTOR_STATS.total.toLocaleString()} apps...`
                }
                aria-label={zh ? "搜索连接器" : "Search connectors"}
                className="h-10 w-full rounded-full bg-control/75 pr-9 pl-9.5 text-[13.5px] text-fg placeholder:text-subtle outline-none transition-colors hover:bg-control focus:bg-panel focus:ring-1 focus:ring-fg/15"
              />
              {query ? (
                <button
                  type="button"
                  aria-label={zh ? "清空搜索" : "Clear search"}
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-subtle transition-colors hover:bg-fg/10 hover:text-fg"
                >
                  <Icon icon={Cancel01Icon} size={13} strokeWidth={2} />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded bg-fg/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-subtle sm:inline-block"
                >
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Borderless single-row category strip with soft edge fade */}
          <div
            ref={catScrollRef}
            onScroll={updateCatFade}
            role="radiogroup"
            aria-label={zh ? "按分类筛选连接器" : "Filter connectors by category"}
            className={`scrollbar-none mt-7 flex items-center gap-1 overflow-x-auto pb-0.5 ${catMaskClass}`}
          >
            <button
              type="button"
              role="radio"
              aria-checked={category === "all"}
              onClick={() => setCategory("all")}
              className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] font-medium transition-colors ${
                category === "all"
                  ? "bg-fg text-bg"
                  : "text-muted hover:bg-control/60 hover:text-fg"
              }`}
            >
              {zh ? "全部" : "All"}
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={category === "oauth"}
              onClick={() => setCategory("oauth")}
              className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] font-medium transition-colors ${
                category === "oauth"
                  ? "bg-fg text-bg"
                  : "text-muted hover:bg-control/60 hover:text-fg"
              }`}
            >
              {zh ? "一键连接" : "1-click"}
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
                  className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-fg text-bg"
                      : "text-muted hover:bg-control/60 hover:text-fg"
                  }`}
                >
                  {categoryLabel(cat.id)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Minimal borderless directory grid */}
        <div id="all-connectors" className="pt-2 pb-10 sm:pt-3 sm:pb-12">
          {visibleItems.length > 0 ? (
            <div ref={gridRef} className="relative">
              <div className="-mx-3 grid grid-cols-1 gap-x-2 gap-y-1 sm:-mx-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleItems.map((connector, index) => (
                  <ConnectorCard
                    key={connector.id}
                    connector={connector}
                    onPick={setSelected}
                    spawnDelayMs={
                      index >= INITIAL_BATCH
                        ? Math.min((index - INITIAL_BATCH) % PAGE_BATCH, 14) * 16
                        : undefined
                    }
                  />
                ))}
              </div>

              <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
            </div>
          ) : (
            <div className="rounded-2xl bg-panel/50 px-6 py-16 text-center">
              <p className="text-[14.5px] font-medium text-fg">
                {zh ? `没有找到匹配 "${query}" 的连接器` : `No connectors match "${query}"`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
                className="mt-4 inline-flex h-9 items-center rounded-full bg-control px-4 text-[13px] font-medium text-fg transition-colors hover:bg-control-hover"
              >
                {zh ? "重置筛选" : "Reset filters"}
              </button>
            </div>
          )}
        </div>
      </Container>

      {/* Progressive bottom blur + scrim veil anchored to viewport edge while grid extends below fold */}
      <div
        aria-hidden="true"
        className={`web-connectors-veil ${showVeil ? "opacity-100" : "opacity-0"}`}
      >
        <div className="web-connectors-veil-blur web-connectors-veil-blur-1" />
        <div className="web-connectors-veil-blur web-connectors-veil-blur-2" />
        <div className="web-connectors-veil-scrim" />
      </div>

      {/* Minimal detail modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connector-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-panel p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-fg/[0.08]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <LogoTile connector={selected} size={22} box="h-11 w-11 rounded-xl" />
                <div className="min-w-0">
                  <h3
                    id="connector-modal-title"
                    className="font-display text-[20px] font-medium tracking-[-0.02em] text-fg"
                  >
                    {selected.name}
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-subtle">
                    {categoryLabel(selected.category)}
                    {selected.oneClick ? (zh ? " · 一键连接" : " · 1-click sign-in") : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={zh ? "关闭" : "Close"}
                onClick={() => setSelected(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-control/60 text-muted transition-colors hover:bg-control hover:text-fg"
              >
                <Icon icon={Cancel01Icon} size={14} strokeWidth={2} />
              </button>
            </div>

            <p className="mt-4 text-[14.5px] leading-[1.6] text-muted">{selected.description}</p>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <a
                href={localePath(locale, "/desktop")}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-4 text-[13px] font-medium text-bg transition-opacity hover:opacity-90"
              >
                <span>{zh ? "获取 Acestes" : "Get Acestes"}</span>
                <Icon icon={ArrowRight01Icon} size={13} strokeWidth={2} />
              </a>
              <a
                href={localePath(locale, "/cloud")}
                className="inline-flex h-9 items-center rounded-full bg-control px-4 text-[13px] font-medium text-fg transition-colors hover:bg-control-hover"
              >
                <span>{zh ? "云端版" : "Cloud"}</span>
              </a>
              {selected.homepage && (
                <a
                  href={selected.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto inline-flex h-9 items-center gap-1 px-2 text-[13px] text-muted transition-colors hover:text-fg"
                >
                  <span>{zh ? "官网" : "Website"}</span>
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
