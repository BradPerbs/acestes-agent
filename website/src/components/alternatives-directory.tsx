"use client";

import { useMemo, useState } from "react";
import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  ACESTES_MATRIX,
  ALTERNATIVE_CATEGORIES,
  ALTERNATIVES_UPDATED,
  alternativeHref,
  alternatives,
  type AlternativeCategory,
  type AlternativeItem,
} from "@/lib/alternatives-data";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { site } from "@/lib/site";
import { CompetitorMark } from "./alternative-mark";
import { HubPriceChart } from "./alternative-widgets";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { StillFace } from "./still-face";
import { ButtonLink } from "./ui";

function ComparisonCell({ item, locale = "en" }: { item: AlternativeItem; locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <a
      href={localePath(locale, alternativeHref(item.slug))}
      className="group/alt flex h-full flex-col bg-bg px-5 py-7 transition-colors hover:bg-panel/60 sm:px-8 sm:py-8"
    >
      <div className="flex items-center justify-between gap-3">
        <CompetitorMark item={item} size="lg" bare />
        <span className="text-[12.5px] text-subtle">{item.category}</span>
      </div>

      <div className="mt-5 flex items-center gap-1.5">
        <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
          {zh ? `Acestes 对比 ${item.name}` : `Acestes vs ${item.name}`}
        </h3>
        <Icon
          icon={ArrowRight01Icon}
          size={15}
          strokeWidth={2}
          className="shrink-0 text-subtle transition-all duration-200 group-hover/alt:translate-x-0.5 group-hover/alt:text-fg"
        />
      </div>

      <p className="mt-2 flex-1 text-[14px] leading-[1.55] text-muted">{item.cardSummary}</p>

      <div className="mt-5 flex items-center justify-between gap-3 pt-2 text-[13px]">
        <span className="font-medium text-fg/85">{item.priceCompare.competitorPriceLabel}</span>
        <span className="font-medium text-accent">{zh ? "查看对比 →" : "Compare →"}</span>
      </div>
    </a>
  );
}

export function AlternativesDirectory({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AlternativeCategory | "All">("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alternatives.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.maker.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.cardSummary.toLowerCase().includes(q) ||
        item.matrix.startingPrice.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <section aria-labelledby="alternatives-title" className="relative">
      <Container>
        {/* Breadcrumb + Hero */}
        <div className="border-b border-line px-5 pt-10 pb-12 sm:px-10 sm:pt-12 sm:pb-16 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-muted">
            <nav aria-label={zh ? "面包屑导航" : "Breadcrumb"}>
              <ol className="flex items-center gap-2">
                <li>
                  <a href={localePath(locale, "/")} className="transition-colors hover:text-fg">
                    {zh ? "首页" : "Home"}
                  </a>
                </li>
                <li aria-hidden="true" className="text-subtle">
                  /
                </li>
                <li className="text-fg">{zh ? "产品对比" : "Alternatives"}</li>
              </ol>
            </nav>
            <span className="text-[13px] text-subtle">
              {zh
                ? `更新于 ${ALTERNATIVES_UPDATED} · 共 ${alternatives.length} 篇对比`
                : `Updated ${ALTERNATIVES_UPDATED} · ${alternatives.length} comparisons`}
            </span>
          </div>

          <h1
            id="alternatives-title"
            className="mt-7 max-w-[1000px] font-display text-[40px] leading-[1.03] font-medium tracking-[-0.04em] sm:text-[56px]"
          >
            <span className="block text-fg">
              {zh ? "Acestes 与其他 AI 智能体对比。" : "Acestes vs other AI agents."}
            </span>
            <span className="block text-muted">
              {zh ? "真实价格、功能与取舍一目了然。" : "Real prices, features and trade-offs side by side."}
            </span>
          </h1>

          <p className="mt-5 max-w-[680px] text-[16.5px] leading-relaxed text-muted">
            {zh
              ? "每一页都基于公开定价、支持模型、本地电脑操控与云端托管逐项对照，并坦诚说明什么情况下另一款工具更适合你。"
              : "Every page compares public pricing, models, local computer use and cloud hosting, and says plainly when the other tool fits better."}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DownloadButton size="md" other={false} locale={locale} />
            <ButtonLink href={site.cloud} external variant="outline" size="md">
              {zh ? "打开 Acestes Cloud ↗" : "Open Acestes Cloud ↗"}
            </ButtonLink>
            <a
              href="#compare-matrix"
              className="inline-flex h-11 items-center px-3 text-[14.5px] font-medium text-muted transition-colors hover:text-fg"
            >
              {zh ? "跳到完整对比表 ↓" : "Jump to full table ↓"}
            </a>
          </div>
        </div>

        {/* Visual Price Bar Chart right under the hero */}
        <HubPriceChart locale={locale} />

        {/* Filter + Hairline blueprint grid (zero rounded card clutter) */}
        <div id="all-alternatives" className="border-b border-line">
          <div className="border-b border-line px-5 py-10 sm:px-10 sm:py-12 lg:px-12">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div>
                <p className="text-[13.5px] font-medium text-accent">
                  {zh ? `全部 ${alternatives.length} 篇对比指南` : `All ${alternatives.length} guides`}
                </p>
                <h2 className="mt-1 font-display text-[28px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[34px]">
                  {zh ? "选择一个对比对象" : "Pick a comparison"}
                </h2>
              </div>

              <label className="relative block w-full md:w-[300px]">
                <span className="sr-only">{zh ? "搜索对比产品" : "Search alternatives"}</span>
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle">
                  <Icon icon={Search01Icon} size={16} strokeWidth={1.8} />
                </span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={zh ? "搜索 Dots、Muse、OpenClaw..." : "Search Dots, Muse, OpenClaw..."}
                  className="h-11 w-full rounded-full border border-line bg-panel pr-4 pl-10 text-[14.5px] text-fg placeholder:text-subtle transition-colors focus:border-fg/35 focus:outline-none"
                />
              </label>
            </div>

            <div role="tablist" aria-label={zh ? "按分类筛选" : "Filter by category"} className="mt-6 flex flex-wrap items-center gap-2">
              {(["All", ...ALTERNATIVE_CATEGORIES] as const).map((cat) => {
                const active = category === cat;
                const count =
                  cat === "All" ? alternatives.length : alternatives.filter((a) => a.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                      active
                        ? "bg-fg text-bg"
                        : "border border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
                    }`}
                  >
                    <span>{cat === "All" && zh ? "全部" : cat}</span>
                    <span className={`text-[12px] ${active ? "text-bg/70" : "text-subtle"}`}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-[15px] text-muted">
                {zh ? `没有找到匹配 “${query}” 的对比。` : <>No comparisons match &ldquo;{query}&rdquo;.</>}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
                className="mt-4 inline-flex h-9 items-center rounded-full border border-line px-4 text-[13.5px] font-medium text-fg transition-colors hover:bg-panel-2"
              >
                {zh ? `显示全部 ${alternatives.length} 篇对比` : `Show all ${alternatives.length} comparisons`}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <ComparisonCell key={item.slug} item={item} locale={locale} />
              ))}
            </div>
          )}
        </div>

        {/* Full quick-scan comparison matrix */}
        <div id="compare-matrix" className="scroll-mt-20 px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[13.5px] font-medium text-subtle">{zh ? "参数总览表" : "Reference table"}</p>
              <h2 className="mt-1 font-display text-[28px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[34px]">
                {zh ? `全部 ${alternatives.length} 款智能体一览` : `All ${alternatives.length} agents at a glance`}
              </h2>
            </div>
            <a
              href={localePath(locale, "/pricing")}
              className="text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              {zh ? "查看 Acestes 定价" : "See Acestes pricing"}
            </a>
          </div>

          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-fg/20">
                  <th scope="col" className="py-3.5 pr-4 font-medium text-subtle">
                    {zh ? "产品" : "Product"}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-subtle">
                    {zh ? "许可协议" : "License"}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-subtle">
                    {zh ? "本地运行" : "Runs locally"}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-subtle">
                    {zh ? "自带模型" : "Bring your own AI"}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-subtle">
                    {zh ? "起步价" : "Starting price"}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-subtle">
                    {zh ? "电脑操作" : "Computer use"}
                  </th>
                  <th scope="col" className="py-3.5 pl-4 text-right font-medium text-subtle">
                    {zh ? "详情" : "Guide"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr className="bg-accent/[0.06]">
                  <th scope="row" className="py-4 pr-4 pl-3 font-medium text-fg">
                    <span className="inline-flex items-center gap-2.5">
                      <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={22} />
                      <span>Acestes</span>
                    </span>
                  </th>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.license}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.runsLocally}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.bringYourOwnAi}</td>
                  <td className="px-4 py-4 font-medium text-fg">{ACESTES_MATRIX.startingPrice}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.computerUse}</td>
                  <td className="py-4 pr-3 pl-4 text-right">
                    <a href={localePath(locale, "/pricing")} className="font-medium text-accent hover:underline">
                      {zh ? "套餐 →" : "Plans →"}
                    </a>
                  </td>
                </tr>

                {alternatives.map((item) => (
                  <tr key={item.slug} className="transition-colors hover:bg-panel/40">
                    <th scope="row" className="py-4 pr-4 pl-3 font-medium text-fg">
                      <a
                        href={localePath(locale, alternativeHref(item.slug))}
                        className="inline-flex items-center gap-2.5 transition-colors hover:text-accent"
                      >
                        <CompetitorMark item={item} size="sm" />
                        <span>{item.name}</span>
                      </a>
                    </th>
                    <td className="px-4 py-4 text-muted">{item.matrix.license}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.runsLocally}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.bringYourOwnAi}</td>
                    <td className="px-4 py-4 text-fg/90">{item.matrix.startingPrice}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.computerUse}</td>
                    <td className="py-4 pr-3 pl-4 text-right whitespace-nowrap">
                      <a
                        href={localePath(locale, alternativeHref(item.slug))}
                        className="font-medium text-muted transition-colors hover:text-fg"
                      >
                        {zh ? "对比 →" : "Compare →"}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Container>
    </section>
  );
}
