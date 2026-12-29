"use client";

import { useState } from "react";
import { ArrowRight01Icon, PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  ALTERNATIVES_UPDATED,
  alternativeHref,
  alternatives,
  type AlternativeItem,
} from "@/lib/alternatives-data";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { site } from "@/lib/site";
import { CompetitorMark } from "./alternative-mark";
import { CapabilityScoreboard, PriceComparisonBlock } from "./alternative-widgets";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { LiveFace } from "./live-face";
import { StillFace } from "./still-face";
import { ButtonLink } from "./ui";

const JUMP_LINKS = [
  { id: "price-comparison", label: "Cost comparison", labelZh: "费用对比" },
  { id: "capabilities", label: "Quick checklist", labelZh: "能力清单" },
  { id: "which-to-choose", label: "Which one fits", labelZh: "怎么选" },
  { id: "comparison", label: "Full comparison", labelZh: "详细对照" },
  { id: "why-acestes", label: "Why switch", labelZh: "为何切换" },
  { id: "faq", label: "FAQ and sources", labelZh: "常见问题与来源" },
] as const;

export function AlternativeDetail({
  item,
  related,
  locale = "en",
}: {
  item: AlternativeItem;
  related: AlternativeItem[];
  locale?: SiteLocale;
}) {
  const zh = locale === "zh";
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <article className="relative">
      <Container>
        {/* Hero: Breadcrumb, BIG unboxed logos at the top, headline, actions */}
        <div className="border-b border-line px-5 pt-8 pb-12 sm:px-10 sm:pt-10 sm:pb-16 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-muted">
            <nav aria-label={zh ? "面包屑导航" : "Breadcrumb"}>
              <ol className="flex flex-wrap items-center gap-2">
                <li>
                  <a href={localePath(locale, "/")} className="transition-colors hover:text-fg">
                    {zh ? "首页" : "Home"}
                  </a>
                </li>
                <li aria-hidden="true" className="text-subtle">
                  /
                </li>
                <li>
                  <a href={localePath(locale, "/alternatives")} className="transition-colors hover:text-fg">
                    {zh ? "产品对比" : "Alternatives"}
                  </a>
                </li>
                <li aria-hidden="true" className="text-subtle">
                  /
                </li>
                <li className="text-fg">{zh ? `Acestes 对比 ${item.shortName}` : `Acestes vs ${item.shortName}`}</li>
              </ol>
            </nav>

            <span className="text-[13px] text-subtle">
              {item.category} · {zh ? `更新于 ${ALTERNATIVES_UPDATED}` : `Updated ${ALTERNATIVES_UPDATED}`}
            </span>
          </div>

          {/* Big freestanding logos directly on the page (no card/pill wrapper) */}
          <div className="mt-10 flex items-center gap-5 sm:mt-12 sm:gap-7">
            <span className="agent-float inline-grid place-items-center">
              <LiveFace shape="squircle" from="#7C3AED" to="#C084FC" size={62} />
            </span>
            <span
              aria-hidden="true"
              className="font-display text-[22px] font-medium tracking-[-0.02em] text-subtle sm:text-[26px]"
            >
              vs
            </span>
            <CompetitorMark item={item} size="hero" bare />
          </div>

          <h1 className="mt-7 max-w-[920px] font-display text-[42px] leading-[1.02] font-medium tracking-[-0.04em] text-fg sm:text-[60px]">
            {zh ? `Acestes 对比 ${item.name}` : `Acestes vs ${item.name}`}
          </h1>

          <p className="mt-5 max-w-[740px] text-[17px] leading-[1.6] text-muted sm:text-[18.5px]">{item.heroLead}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DownloadButton size="md" other={false} locale={locale} />
            <ButtonLink href={site.cloud} external variant="outline" size="md">
              {zh ? "打开 Acestes Cloud ↗" : "Open Acestes Cloud ↗"}
            </ButtonLink>
            <a
              href={localePath(locale, "/pricing")}
              className="inline-flex h-11 items-center px-3 text-[14.5px] font-medium text-muted transition-colors hover:text-fg"
            >
              {zh ? "查看 Acestes 定价" : "See Acestes pricing"}
            </a>
          </div>
        </div>

        {/* 3-column hairline quick-verdict strip (no boxes) */}
        <div className="grid grid-cols-1 gap-px border-b border-line bg-line md:grid-cols-3">
          <div className="bg-bg px-5 py-6 sm:px-10 lg:px-12">
            <p className="text-[13px] font-medium text-subtle">{zh ? "起步价格" : "Entry paid price"}</p>
            <p className="mt-2 font-display text-[22px] leading-snug font-medium tracking-[-0.02em] text-fg">
              {zh ? "桌面端 $0 · 云端 $20/月" : "$0 desktop · $20/mo Cloud"}
            </p>
            <p className="mt-1 text-[13.5px] text-muted">
              {item.shortName}: {item.priceCompare.competitorPriceLabel}
            </p>
          </div>

          <div className="bg-bg px-5 py-6 sm:px-10 lg:px-12">
            <p className="text-[13px] font-medium text-subtle">{zh ? "运行位置" : "Where it runs"}</p>
            <p className="mt-2 font-display text-[22px] leading-snug font-medium tracking-[-0.02em] text-fg">
              {zh ? "你的电脑 + 专属云电脑" : "Your PC + Cloud computer"}
            </p>
            <p className="mt-1 text-[13.5px] text-muted">
              {item.shortName}: {item.matrix.runsLocally}
            </p>
          </div>

          <div className="bg-bg px-5 py-6 sm:px-10 lg:px-12">
            <p className="text-[13px] font-medium text-subtle">{zh ? "AI 模型" : "AI models"}</p>
            <p className="mt-2 font-display text-[22px] leading-snug font-medium tracking-[-0.02em] text-fg">
              {zh ? "任意模型 + 每月 $50 内置额度" : "Any model + $50/mo bundled"}
            </p>
            <p className="mt-1 text-[13.5px] text-muted">
              {item.shortName}: {item.matrix.bringYourOwnAi}
            </p>
          </div>
        </div>

        {/* Clean horizontal jump bar */}
        <nav
          aria-label={zh ? "页面快捷跳转" : "Jump to section"}
          className="scrollbar-none flex items-center gap-1 overflow-x-auto border-b border-line bg-panel/40 px-4 py-2.5 sm:px-8 lg:px-10"
        >
          {JUMP_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className="shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px] font-medium text-muted transition-colors hover:bg-panel-2 hover:text-fg"
            >
              {zh ? link.labelZh : link.label}
            </a>
          ))}
        </nav>

        {/* 1. Interactive Price & Yearly Cost Comparison */}
        <PriceComparisonBlock item={item} locale={locale} />

        {/* 2. Scannable 8-Point Capability Checklist */}
        <CapabilityScoreboard item={item} locale={locale} />

        {/* 3. Full-bleed 2-column honest split (NO floating cards) */}
        <section id="which-to-choose" aria-labelledby="choose-title" className="scroll-mt-24 border-b border-line">
          <div className="border-b border-line px-5 py-10 sm:px-10 sm:py-12 lg:px-12">
            <p className="text-[13.5px] font-medium text-accent">{zh ? "客观选型建议" : "Honest fit"}</p>
            <h2
              id="choose-title"
              className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]"
            >
              {zh ? "哪一款更适合你的工作流" : "Which one fits your workflow"}
            </h2>
          </div>

          <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="bg-accent/[0.035] px-5 py-10 sm:px-10 sm:py-12 lg:px-12">
              <div className="flex items-center gap-3.5">
                <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={34} />
                <h3 className="font-display text-[22px] font-medium tracking-[-0.02em] text-fg">
                  {zh ? "适合选 Acestes 的情况" : "Choose Acestes when"}
                </h3>
              </div>
              <ul className="mt-7 space-y-4">
                {item.chooseAcestes.map((point) => (
                  <li key={point} className="flex items-start gap-3 text-[15px] leading-relaxed text-fg/90">
                    <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                      <Icon icon={Tick02Icon} size={12} strokeWidth={2.5} />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-bg px-5 py-10 sm:px-10 sm:py-12 lg:px-12">
              <div className="flex items-center gap-3.5">
                <CompetitorMark item={item} size="md" bare />
                <h3 className="font-display text-[22px] font-medium tracking-[-0.02em] text-fg">
                  {zh ? `适合选 ${item.shortName} 的情况` : `Choose ${item.shortName} when`}
                </h3>
              </div>
              <ul className="mt-7 space-y-4">
                {item.chooseCompetitor.map((point) => (
                  <li key={point} className="flex items-start gap-3 text-[15px] leading-relaxed text-muted">
                    <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full border border-line bg-panel text-muted">
                      <Icon icon={Tick02Icon} size={12} strokeWidth={2.2} />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 4. Full Side-by-side Detail Table */}
        <section
          id="comparison"
          aria-labelledby="comparison-title"
          className="scroll-mt-24 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12"
        >
          <p className="text-[13.5px] font-medium text-accent">{zh ? "逐项对照" : "In detail"}</p>
          <h2
            id="comparison-title"
            className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]"
          >
            {zh ? "详细功能对比" : "Side-by-side breakdown"}
          </h2>
          <p className="mt-2 text-[15px] text-muted">
            {zh
              ? `基于公开文档，将 Acestes 桌面端与 Acestes Cloud 与 ${item.name} 逐项对比。`
              : `Comparing Acestes Desktop and Acestes Cloud against ${item.name} from public docs.`}
          </p>

          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14.5px]">
              <thead>
                <tr className="border-b border-fg/20">
                  <th scope="col" className="w-[20%] py-4 pr-4 text-[13px] font-medium text-subtle">
                    {zh ? "维度" : "Area"}
                  </th>
                  <th scope="col" className="w-[40%] rounded-t-xl bg-accent/[0.06] px-5 py-4 font-medium text-fg">
                    <span className="inline-flex items-center gap-2">
                      <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
                      <span>Acestes</span>
                    </span>
                  </th>
                  <th scope="col" className="w-[40%] px-5 py-4 font-medium text-muted">
                    <span className="inline-flex items-center gap-2">
                      <CompetitorMark item={item} size="sm" />
                      <span>{item.shortName}</span>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {item.rows.map((row) => (
                  <tr key={row.topic} className="align-top transition-colors hover:bg-panel/25">
                    <th scope="row" className="py-5 pr-4 font-medium text-fg">
                      {row.topic}
                    </th>
                    <td className="bg-accent/[0.035] px-5 py-5 leading-relaxed text-fg/95">{row.acestes}</td>
                    <td className="px-5 py-5 leading-relaxed text-muted">{row.competitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Numbered editorial switch rows (NO generic 3-card row) */}
        <section
          id="why-acestes"
          aria-labelledby="why-title"
          className="scroll-mt-24 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12"
        >
          <p className="text-[13.5px] font-medium text-accent">{zh ? "迁移理由" : "Making the switch"}</p>
          <h2
            id="why-title"
            className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]"
          >
            {zh ? `为什么团队从 ${item.shortName} 切换到 Acestes` : `Why teams move from ${item.shortName} to Acestes`}
          </h2>

          <ol className="mt-9 divide-y divide-line border-y border-line">
            {item.whySwitch.map((point, idx) => (
              <li
                key={point.title}
                className="grid grid-cols-1 gap-3 py-7 md:grid-cols-[72px_minmax(0,320px)_minmax(0,1fr)] md:items-baseline md:gap-8"
              >
                <span className="font-mono text-[13px] text-accent">0{idx + 1}</span>
                <h3 className="font-display text-[20px] leading-snug font-medium tracking-[-0.02em] text-fg">
                  {point.title}
                </h3>
                <p className="text-[15px] leading-relaxed text-muted">{point.body}</p>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DownloadButton size="md" other={false} locale={locale} />
            <ButtonLink href={site.cloud} external variant="outline" size="md">
              {zh ? "打开 Acestes Cloud ↗" : "Open Acestes Cloud ↗"}
            </ButtonLink>
            <ButtonLink href={site.repo} external variant="ghost" size="md">
              {zh ? "在 GitHub 查看源码 ↗" : "View source on GitHub ↗"}
            </ButtonLink>
          </div>
        </section>

        {/* 6. FAQ + Sources in a clean 2-column editorial split */}
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24 border-b border-line">
          <div className="grid grid-cols-1 divide-y divide-line lg:grid-cols-[minmax(0,1fr)_380px] lg:divide-x lg:divide-y-0">
            <div className="px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
              <p className="text-[13.5px] font-medium text-accent">{zh ? "常见问题" : "Questions"}</p>
              <h2
                id="faq-title"
                className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[34px]"
              >
                {zh ? "常见疑问解答" : "Common questions"}
              </h2>

              <div className="mt-7 divide-y divide-line border-y border-line">
                {item.faqs.map((f, i) => {
                  const isOpen = openFaq === i;
                  return (
                    <div key={f.q}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : i)}
                        className="flex w-full items-center justify-between gap-4 py-5 text-left text-[16px] font-medium text-fg transition-colors hover:text-accent"
                      >
                        <span>{f.q}</span>
                        <span
                          aria-hidden="true"
                          className={`grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-200 ${
                            isOpen ? "rotate-45 text-fg" : ""
                          }`}
                        >
                          <Icon icon={PlusSignIcon} size={14} strokeWidth={2} />
                        </span>
                      </button>
                      {isOpen && <p className="pb-5 pr-8 text-[15px] leading-relaxed text-muted">{f.a}</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div id="sources" className="bg-panel/30 px-5 py-12 sm:px-10 sm:py-16 lg:px-10">
              <p className="text-[13.5px] font-medium text-subtle">{zh ? "公开核验文档" : "Verified docs"}</p>
              <h2 className="mt-1.5 font-display text-[24px] leading-[1.1] font-medium tracking-[-0.025em] text-fg">
                {zh ? "参考来源" : "Sources"}
              </h2>
              <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
                {zh
                  ? `关于 ${item.name} 的信息均于 ${ALTERNATIVES_UPDATED} 核验自其官方公开页面。`
                  : `Facts for ${item.name} were checked from official public pages on ${ALTERNATIVES_UPDATED}.`}
              </p>

              <ul className="mt-6 space-y-3 text-[14px]">
                {item.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1.5 text-fg underline decoration-line underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                    >
                      <span>{src.label}</span>
                      <span aria-hidden="true" className="shrink-0 text-[12px] text-subtle">
                        ↗
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. More comparisons as a tight blueprint hairline grid with big real logos */}
        <section id="more-comparisons" aria-labelledby="more-title" className="scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-5 py-10 sm:px-10 lg:px-12">
            <div>
              <p className="text-[13.5px] font-medium text-subtle">{zh ? "继续对比" : "Keep comparing"}</p>
              <h2
                id="more-title"
                className="mt-1 font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]"
              >
                {zh ? "更多产品对比" : "More comparisons"}
              </h2>
            </div>
            <a
              href={localePath(locale, "/alternatives")}
              className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              <span>{zh ? `查看全部 ${alternatives.length} 篇对比` : `View all ${alternatives.length} alternatives`}</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>

          <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
            {related.map((rel) => (
              <a
                key={rel.slug}
                href={localePath(locale, alternativeHref(rel.slug))}
                className="group/rel flex items-start gap-4 bg-bg px-5 py-6 transition-colors hover:bg-panel/60 sm:px-8 sm:py-7"
              >
                <CompetitorMark item={rel} size="lg" bare />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-[16px] font-medium tracking-[-0.015em] text-fg">
                      {zh ? `Acestes 对比 ${rel.name}` : `Acestes vs ${rel.name}`}
                    </h3>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={15}
                      strokeWidth={2}
                      className="shrink-0 text-subtle transition-transform duration-200 group-hover/rel:translate-x-0.5 group-hover/rel:text-fg"
                    />
                  </div>
                  <p className="mt-1 text-[13px] text-muted">{rel.priceCompare.competitorPriceLabel}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      </Container>
    </article>
  );
}
