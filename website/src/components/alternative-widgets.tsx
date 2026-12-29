"use client";

import { useState } from "react";
import { Cancel01Icon, MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  CAPABILITY_LABELS,
  alternativeHref,
  alternatives,
  type AlternativeItem,
  type CapabilityStatus,
} from "@/lib/alternatives-data";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { CompetitorMark } from "./alternative-mark";
import { Icon } from "./icon";
import { StillFace } from "./still-face";

function formatUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/** Interactive Monthly / Yearly visual cost comparison for a single competitor page. */
export function PriceComparisonBlock({ item, locale = "en" }: { item: AlternativeItem; locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [period, setPeriod] = useState<"monthly" | "yearly">("yearly");
  const mult = period === "yearly" ? 12 : 1;
  const suffix = period === "yearly" ? (zh ? "/年" : "/year") : zh ? "/月" : "/month";
  const pc = item.priceCompare;

  // For Rakazo ($15/mo BYOK), show the realistic total with a standard $20 AI plan beside the $15 base fee.
  const isByokHosted = pc.competitorMonthly !== null && pc.competitorMonthly > 0 && !pc.competitorIncludesAi;
  const effectiveCompMonthly = isByokHosted ? (pc.competitorMonthly ?? 0) + 20 : pc.competitorMonthly;

  const compTotal = effectiveCompMonthly !== null ? effectiveCompMonthly * mult : null;
  const acestesCloudTotal = 20 * mult;
  const acestesIncludedAiTotal = 50 * mult;

  const maxBar = Math.max(acestesCloudTotal, compTotal ?? 0, 50 * mult);
  const pct = (val: number) => `${Math.max(4, Math.min(100, Math.round((val / maxBar) * 100)))}%`;

  const annualSavings =
    effectiveCompMonthly !== null && effectiveCompMonthly > 20 ? (effectiveCompMonthly - 20) * 12 : null;

  return (
    <section
      id="price-comparison"
      aria-labelledby="price-compare-title"
      className="scroll-mt-24 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[13.5px] font-medium text-accent">{zh ? "费用拆解" : "Cost breakdown"}</p>
          <h2
            id="price-compare-title"
            className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]"
          >
            {zh
              ? `实际花费${annualSavings ? `：每年省 ${formatUsd(annualSavings)}` : ""}`
              : `What you pay${annualSavings ? `: save ${formatUsd(annualSavings)}/year` : ""}`}
          </h2>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-muted">{pc.takeaway}</p>
        </div>

        <div
          role="radiogroup"
          aria-label={zh ? "计费周期" : "Billing period"}
          className="inline-flex rounded-full border border-line bg-panel p-1"
        >
          {(["monthly", "yearly"] as const).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPeriod(p)}
                className={`h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                  active ? "bg-fg text-bg" : "text-muted hover:text-fg"
                }`}
              >
                {p === "monthly" ? (zh ? "按月" : "Monthly") : zh ? "按年" : "Yearly"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal visual bar comparison directly on hairline rules */}
      <div className="mt-9 divide-y divide-line border-y border-line">
        {/* Row 1: Acestes Desktop */}
        <div className="grid grid-cols-1 items-center gap-4 py-6 md:grid-cols-[240px_minmax(0,1fr)_170px] md:gap-6">
          <div className="flex items-center gap-3">
            <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={30} />
            <div>
              <p className="text-[15.5px] font-medium text-fg">Acestes Desktop</p>
              <p className="text-[12.5px] text-muted">Your own PC + your AI accounts</p>
            </div>
          </div>

          <div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-panel-2">
              <div className="h-full w-[3%] rounded-full bg-ok" />
            </div>
            <p className="mt-2 text-[13px] text-muted">
              Free forever on Windows, macOS and Linux. Zero seat fee, zero credit meter.
            </p>
          </div>

          <div className="md:text-right">
            <p className="font-display text-[30px] leading-none font-medium tracking-[-0.03em] text-fg tabular-nums">
              $0
              <span className="ml-1 font-sans text-[13.5px] font-normal text-muted">{suffix}</span>
            </p>
          </div>
        </div>

        {/* Row 2: Acestes Cloud Pro */}
        <div className="grid grid-cols-1 items-center gap-4 bg-accent/[0.04] py-6 md:grid-cols-[240px_minmax(0,1fr)_170px] md:gap-6 md:px-4 md:-mx-4">
          <div className="flex items-center gap-3">
            <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={30} />
            <div>
              <p className="text-[15.5px] font-medium text-fg">Acestes Cloud Pro</p>
              <p className="text-[12.5px] text-accent">Cloud computer + AI included</p>
            </div>
          </div>

          <div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-panel-2">
              <div
                className="h-full rounded-full bg-accent-strong transition-all duration-500"
                style={{ width: pct(acestesCloudTotal) }}
              />
            </div>
            <p className="mt-2 text-[13px] text-fg/85">
              Includes <strong className="font-medium text-fg">{formatUsd(acestesIncludedAiTotal)}{suffix}</strong> of
              GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon &amp; Gemini Helium plus a persistent Cloud computer.
            </p>
          </div>

          <div className="md:text-right">
            <p className="font-display text-[30px] leading-none font-medium tracking-[-0.03em] text-fg tabular-nums">
              {formatUsd(acestesCloudTotal)}
              <span className="ml-1 font-sans text-[13.5px] font-normal text-muted">{suffix}</span>
            </p>
          </div>
        </div>

        {/* Row 3: Competitor */}
        <div className="grid grid-cols-1 items-center gap-4 py-6 md:grid-cols-[240px_minmax(0,1fr)_170px] md:gap-6">
          <div className="flex items-center gap-3">
            <CompetitorMark item={item} size="sm" />
            <div>
              <p className="text-[15.5px] font-medium text-fg">{item.name}</p>
              <p className="text-[12.5px] text-muted">{item.maker}</p>
            </div>
          </div>

          <div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-panel-2">
              {compTotal !== null ? (
                <div
                  className="h-full rounded-full bg-fg/40 transition-all duration-500"
                  style={{ width: compTotal === 0 ? "3%" : pct(compTotal) }}
                />
              ) : (
                <div className="h-full w-1/3 rounded-full bg-fg/15" />
              )}
            </div>
            <p className="mt-2 text-[13px] text-muted">{pc.competitorTierNote}</p>
          </div>

          <div className="md:text-right">
            {compTotal !== null ? (
              <p className="font-display text-[30px] leading-none font-medium tracking-[-0.03em] text-fg tabular-nums">
                {isByokHosted ? `~${formatUsd(compTotal)}` : formatUsd(compTotal)}
                <span className="ml-1 font-sans text-[13.5px] font-normal text-muted">{suffix}</span>
              </p>
            ) : (
              <p className="font-display text-[22px] leading-none font-medium tracking-[-0.02em] text-muted">
                {pc.competitorPriceLabel}
              </p>
            )}
            {isByokHosted && (
              <p className="mt-1 text-[12px] text-subtle">
                {formatUsd((pc.competitorMonthly ?? 0) * mult)} host + ~{formatUsd(20 * mult)} AI
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Clean inline stat strip below bars */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-[13.5px] text-muted">
        <span>
          {zh ? (
            <>
              需要更重度的每日自动化？<strong className="font-medium text-fg">Acestes Cloud Max</strong> 为 $100/月，内含每月 $250 前沿 AI 额度。
            </>
          ) : (
            <>
              Need heavier daily runs? <strong className="font-medium text-fg">Acestes Cloud Max</strong> is $100/month with
              $250/month of frontier AI included.
            </>
          )}
        </span>
        <a
          href={localePath(locale, "/pricing")}
          className="font-medium text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
        >
          {zh ? "查看完整 Acestes 定价 →" : "Full Acestes pricing →"}
        </a>
      </div>
    </section>
  );
}

function StatusPill({
  status,
  highlight = false,
  zh = false,
}: {
  status: CapabilityStatus;
  highlight?: boolean;
  zh?: boolean;
}) {
  if (status === "yes") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-[13.5px] font-medium ${
          highlight ? "text-fg" : "text-fg/90"
        }`}
      >
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ok/15 text-ok">
          <Icon icon={Tick02Icon} size={12} strokeWidth={2.5} />
        </span>
        <span>{zh ? "支持" : "Yes"}</span>
      </span>
    );
  }
  if (status === "partial") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13.5px] text-warn">
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-warn/15 text-warn">
          <Icon icon={MinusSignIcon} size={12} strokeWidth={2.4} />
        </span>
        <span>{zh ? "部分支持" : "Partial"}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13.5px] text-subtle">
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-panel-2 text-subtle">
        <Icon icon={Cancel01Icon} size={11} strokeWidth={2.2} />
      </span>
      <span>{zh ? "不支持" : "No"}</span>
    </span>
  );
}

/** Scannable 8-point capability checklist replacing generic summary cards. */
export function CapabilityScoreboard({ item, locale = "en" }: { item: AlternativeItem; locale?: SiteLocale }) {
  const zh = locale === "zh";
  const compYes = CAPABILITY_LABELS.filter((c) => item.capabilities[c.key] === "yes").length;
  const compPartial = CAPABILITY_LABELS.filter((c) => item.capabilities[c.key] === "partial").length;

  return (
    <section
      id="capabilities"
      aria-labelledby="capabilities-title"
      className="scroll-mt-24 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13.5px] font-medium text-accent">{zh ? "能力清单" : "Quick checklist"}</p>
          <h2
            id="capabilities-title"
            className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]"
          >
            {zh ? "各自实际能做什么" : "What each one actually does"}
          </h2>
        </div>
        <p className="text-[14px] text-muted">
          Acestes <strong className="font-medium text-fg">8/8</strong>
          <span className="mx-2 text-subtle">·</span>
          {item.shortName}{" "}
          <strong className="font-medium text-fg">
            {compYes}/8{compPartial > 0 ? (zh ? `（+${compPartial} 项部分支持）` : ` (+${compPartial} partial)`) : ""}
          </strong>
        </p>
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-left">
          <thead>
            <tr className="border-b border-fg/20">
              <th scope="col" className="w-[56%] pb-3.5 text-[13px] font-medium text-subtle">
                {zh ? "能力项" : "Capability"}
              </th>
              <th scope="col" className="w-[22%] pb-3.5 text-[14px] font-medium text-fg">
                <span className="inline-flex items-center gap-2">
                  <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
                  <span>Acestes</span>
                </span>
              </th>
              <th scope="col" className="w-[22%] pb-3.5 text-[14px] font-medium text-muted">
                <span className="inline-flex items-center gap-2">
                  <CompetitorMark item={item} size="sm" />
                  <span>{item.shortName}</span>
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {CAPABILITY_LABELS.map((cap) => (
              <tr key={cap.key} className="transition-colors hover:bg-panel/35">
                <th scope="row" className="py-4 pr-4 font-normal">
                  <span className="block text-[15px] font-medium text-fg">{cap.label}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{cap.detail}</span>
                </th>
                <td className="py-4">
                  <StatusPill status="yes" highlight zh={zh} />
                </td>
                <td className="py-4">
                  <StatusPill status={item.capabilities[cap.key]} zh={zh} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Interactive visual price chart on the /alternatives hub comparing monthly/yearly entry costs. */
export function HubPriceChart({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const mult = period === "yearly" ? 12 : 1;
  const suffix = period === "yearly" ? (zh ? "/年" : "/yr") : zh ? "/月" : "/mo";

  // Show the paid hosted products with clear published prices alongside Acestes Desktop & Cloud.
  const ranked = alternatives
    .filter((a) => a.priceCompare.competitorMonthly !== null && a.priceCompare.competitorMonthly > 0)
    .map((a) => {
      const effective = a.priceCompare.competitorIncludesAi
        ? (a.priceCompare.competitorMonthly ?? 0)
        : (a.priceCompare.competitorMonthly ?? 0) + 20;
      return { item: a, monthly: effective, isByok: !a.priceCompare.competitorIncludesAi };
    })
    .sort((a, b) => a.monthly - b.monthly);

  const maxVal = Math.max(...ranked.map((r) => r.monthly), 200);

  return (
    <div className="border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13.5px] font-medium text-accent">{zh ? "价格对比" : "Price comparison"}</p>
          <h2 className="mt-1.5 font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] sm:text-[36px]">
            {zh ? "起步付费价格横向对比" : "Entry paid price, side by side"}
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-[15px] text-muted">
            {zh
              ? "Acestes 桌面端永久 $0。Acestes Cloud Pro 为 $20/月，包含专属云电脑和每月 $50 前沿 AI 额度。点击任意一行查看完整对比。"
              : "Acestes Desktop is $0 forever. Acestes Cloud Pro is $20/month and includes a persistent Cloud computer plus $50/month of frontier AI. Click any bar to read the full comparison."}
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label={zh ? "图表计费周期" : "Chart billing period"}
          className="inline-flex rounded-full border border-line bg-panel p-1"
        >
          {(["monthly", "yearly"] as const).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPeriod(p)}
                className={`h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                  active ? "bg-fg text-bg" : "text-muted hover:text-fg"
                }`}
              >
                {p === "monthly" ? (zh ? "按月" : "Monthly") : zh ? "按年" : "Yearly"}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8 space-y-2.5">
        {/* Acestes Desktop */}
        <a
          href={localePath(locale, "/desktop")}
          className="grid grid-cols-[175px_minmax(0,1fr)_96px] items-center gap-3 rounded-xl border border-line bg-panel/40 px-3.5 py-2.5 transition-colors hover:border-fg/25 sm:grid-cols-[230px_minmax(0,1fr)_120px] sm:gap-5"
        >
          <span className="flex items-center gap-2.5 text-[14px] font-medium text-fg">
            <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={22} />
            <span className="truncate">{zh ? "Acestes 桌面端" : "Acestes Desktop"}</span>
          </span>
          <span className="block h-2.5 w-full overflow-hidden rounded-full bg-panel-2">
            <span className="block h-full w-[2.5%] rounded-full bg-ok" />
          </span>
          <span className="text-right font-display text-[15px] font-medium text-ok tabular-nums">
            $0{suffix}
          </span>
        </a>

        {/* Acestes Cloud Pro */}
        <a
          href={localePath(locale, "/pricing")}
          className="grid grid-cols-[175px_minmax(0,1fr)_96px] items-center gap-3 rounded-xl border border-accent/45 bg-accent/[0.06] px-3.5 py-2.5 transition-colors hover:border-accent sm:grid-cols-[230px_minmax(0,1fr)_120px] sm:gap-5"
        >
          <span className="flex items-center gap-2.5 text-[14px] font-medium text-fg">
            <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={22} />
            <span className="truncate">Acestes Cloud Pro</span>
          </span>
          <span className="block h-2.5 w-full overflow-hidden rounded-full bg-panel-2">
            <span
              className="block h-full rounded-full bg-accent-strong transition-all duration-500"
              style={{ width: `${Math.max(4, Math.round((20 / maxVal) * 100))}%` }}
            />
          </span>
          <span className="text-right font-display text-[15px] font-medium text-fg tabular-nums">
            {formatUsd(20 * mult)}{suffix}
          </span>
        </a>

        {/* Paid competitors */}
        {ranked.map(({ item, monthly, isByok }) => (
          <a
            key={item.slug}
            href={localePath(locale, alternativeHref(item.slug))}
            className="group/bar grid grid-cols-[175px_minmax(0,1fr)_96px] items-center gap-3 rounded-xl px-3.5 py-2 transition-colors hover:bg-panel/60 sm:grid-cols-[230px_minmax(0,1fr)_120px] sm:gap-5"
          >
            <span className="flex items-center gap-2.5 text-[14px] text-fg/90 group-hover/bar:text-fg">
              <CompetitorMark item={item} size="sm" />
              <span className="truncate">{item.name}</span>
            </span>
            <span className="block h-2.5 w-full overflow-hidden rounded-full bg-panel-2">
              <span
                className="block h-full rounded-full bg-fg/30 transition-all duration-500 group-hover/bar:bg-fg/55"
                style={{ width: `${Math.max(4, Math.round((monthly / maxVal) * 100))}%` }}
              />
            </span>
            <span className="text-right font-display text-[14.5px] font-medium text-muted tabular-nums group-hover/bar:text-fg">
              {isByok ? `~${formatUsd(monthly * mult)}` : formatUsd(monthly * mult)}
              {suffix}
            </span>
          </a>
        ))}
      </div>

      <p className="mt-5 text-[12.5px] text-subtle">
        Self-hosted MIT tools (OpenClaw, Hermes Agent, Paperclip) are $0 software plus your own AI/hardware; Meta Muse
        and Instinct do not publish public pricing. Rakazo Cloud ($15/mo) requires separate AI subscriptions (~$35/mo
        shown with a $20 AI plan).
      </p>
    </div>
  );
}
