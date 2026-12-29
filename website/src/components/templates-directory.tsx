"use client";

import { useMemo, useState } from "react";
import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  botTemplates,
  FACE_SCALE,
  TEMPLATE_CATEGORIES,
  TEMPLATE_TOOLS,
  type BotTemplate,
  type TemplateCategory,
} from "@/lib/bot-templates";
import { localePath, ROLES_ZH, type SiteLocale } from "@/lib/i18n";
import { Container } from "./frame";
import { Icon } from "./icon";
import { LiveFace } from "./live-face";
import { TemplateToolIcon } from "./template-tool-icon";

function CompactTemplateCard({
  template,
  index,
  locale = "en",
}: {
  template: BotTemplate;
  index: number;
  locale?: SiteLocale;
}) {
  const zh = locale === "zh";
  const zhItem = zh ? ROLES_ZH.templates[template.slug] : null;
  const title = zhItem?.title ?? template.title;
  const summary = zhItem?.summary ?? template.summary;
  const categoryLabel = zh ? (ROLES_ZH.categories[template.category] ?? template.category) : template.category;
  const faceSize = Math.round(58 * FACE_SCALE[template.shape]);
  return (
    <a
      href={localePath(locale, `/templates/${template.slug}`)}
      className="group/c flex h-full flex-col rounded-2xl border border-line bg-bg p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/40"
    >
      <div className="flex h-16 items-center">
        <span
          className="agent-float inline-grid place-items-center"
          style={{ animationDelay: `${-(index * 0.7)}s` }}
        >
          <LiveFace
            shape={template.shape}
            from={template.from}
            to={template.to}
            size={faceSize}
            delay={0.05 + index * 0.05}
          />
        </span>
      </div>

      <div className="mt-4 flex items-center gap-1.5">
        <h3 className="text-[17px] font-medium tracking-[-0.015em] text-fg">{title}</h3>
        <Icon
          icon={ArrowRight01Icon}
          size={15}
          strokeWidth={2}
          className="text-subtle transition-all duration-200 group-hover/c:translate-x-0.5 group-hover/c:text-fg"
        />
      </div>

      <p className="mt-2 flex-1 text-[14px] leading-[1.55] text-muted">{summary}</p>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
        <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
          {categoryLabel}
        </span>
        <span className="flex items-center gap-2 text-subtle" aria-label={zh ? ROLES_ZH.worksBestWith : "Works best with"}>
          {template.tools.map((tool) => (
            <span key={tool} title={TEMPLATE_TOOLS[tool].label} className="inline-flex items-center">
              <TemplateToolIcon tool={tool} size={14} />
            </span>
          ))}
        </span>
      </div>
    </a>
  );
}

export function TemplatesDirectory({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<TemplateCategory | "All">("All");

  const featured = useMemo(() => botTemplates.filter((t) => t.featured).slice(0, 3), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return botTemplates.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      const zhItem = ROLES_ZH.templates[t.slug];
      return (
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (zhItem?.title.toLowerCase().includes(q) ?? false) ||
        (zhItem?.summary.toLowerCase().includes(q) ?? false) ||
        t.tools.some((tool) => TEMPLATE_TOOLS[tool].label.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  return (
    <section aria-labelledby="templates-title" className="relative">
      <Container>
        {/* Breadcrumb + intro */}
        <div className="border-b border-line px-5 pt-10 pb-12 sm:px-10 sm:pt-12 sm:pb-16 lg:px-12">
          <nav aria-label={zh ? "面包屑导航" : "Breadcrumb"} className="text-[13.5px] text-muted">
            <ol className="flex items-center gap-2">
              <li>
                <a href={localePath(locale, "/")} className="transition-colors hover:text-fg">
                  {zh ? "首页" : "Home"}
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">{zh ? "模板" : "Templates"}</li>
            </ol>
          </nav>

          <h1
            id="templates-title"
            className="mt-6 max-w-[1020px] font-display text-[38px] leading-[1.05] font-medium tracking-[-0.035em] sm:text-[48px]"
          >
            <span className="block text-fg">{zh ? "机器人模板。" : "Agent templates."}</span>
            <span className="block text-muted">
              {zh ? "直接挑选现成的岗位，或按你的环境自由调整。" : "Pick a ready-made job, or tune it to your setup."}
            </span>
          </h1>
        </div>

        {/* Featured top 3 */}
        <div className="border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-3 lg:gap-12">
            {featured.map((t, i) => {
              const faceSize = Math.round(132 * FACE_SCALE[t.shape]);
              const zhItem = zh ? ROLES_ZH.templates[t.slug] : null;
              return (
                <a
                  key={t.slug}
                  href={localePath(locale, `/templates/${t.slug}`)}
                  className="group/f flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex h-[156px] items-center">
                    <span
                      className="agent-float inline-grid place-items-center"
                      style={{ animationDelay: `${-(i * 1.1)}s` }}
                    >
                      <LiveFace
                        shape={t.shape}
                        from={t.from}
                        to={t.to}
                        size={faceSize}
                        delay={0.08 + i * 0.1}
                      />
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5">
                    <h2 className="text-[18px] font-medium tracking-[-0.015em] text-fg">{zhItem?.title ?? t.title}</h2>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={16}
                      strokeWidth={2}
                      className="text-subtle transition-all duration-200 group-hover/f:translate-x-0.5 group-hover/f:text-fg"
                    />
                  </div>
                  <p className="mt-1.5 text-[14.5px] leading-[1.55] text-muted">{zhItem?.summary ?? t.summary}</p>
                </a>
              );
            })}
          </div>
        </div>

        {/* All templates + search & category filter */}
        <div id="all-templates" className="px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <h2 className="font-display text-[28px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[34px]">
              {zh ? "挑选你的智能体" : "Find your agent"}
            </h2>

            <label className="relative block w-full md:w-[300px]">
              <span className="sr-only">{zh ? "搜索模板" : "Search templates"}</span>
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle">
                <Icon icon={Search01Icon} size={16} strokeWidth={1.8} />
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={zh ? "搜索模板..." : "Search templates..."}
                className="h-11 w-full rounded-full border border-line bg-panel pr-4 pl-10 text-[14.5px] text-fg placeholder:text-subtle transition-colors focus:border-fg/35 focus:outline-none"
              />
            </label>
          </div>

          <div role="tablist" aria-label={zh ? "按分类筛选" : "Filter by category"} className="mt-6 flex flex-wrap items-center gap-2">
            {(["All", ...TEMPLATE_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              const catLabel =
                cat === "All"
                  ? zh
                    ? "全部"
                    : "All"
                  : zh
                    ? (ROLES_ZH.categories[cat] ?? cat)
                    : cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "bg-fg text-bg"
                      : "border border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
                  }`}
                >
                  {catLabel}
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-line bg-panel/40 px-6 py-12 text-center">
              <p className="text-[15px] text-muted">
                {zh ? `没有找到匹配 “${query}” 的模板。` : <>No templates match &ldquo;{query}&rdquo;.</>}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
                className="mt-4 inline-flex h-9 items-center rounded-full border border-line px-4 text-[13.5px] font-medium text-fg transition-colors hover:bg-panel-2"
              >
                {zh ? "显示全部模板" : "Show all templates"}
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((t, i) => (
                <CompactTemplateCard key={t.slug} template={t} index={i} locale={locale} />
              ))}
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}
