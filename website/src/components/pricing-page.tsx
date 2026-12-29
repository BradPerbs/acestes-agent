"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CloudIcon, ComputerIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { brandPaths } from "@/lib/brand-paths";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { downloadUrl, osLabel, primaryBuild, site } from "@/lib/site";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { useOS } from "@/lib/use-client-info";
import { BrandIcon, Icon } from "./icon";

/*
 * The pricing section and /pricing page: Free (the open source app on your own
 * computer), and two cloud plans that come with a cloud computer and a shared
 * monthly allowance ($50 on Pro, $250 on Max) usable across GPT 6.3 Astra,
 * Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium (mix and match freely).
 */

type Ai = "openai" | "claude" | "gemini";
type BillingCycle = "monthly" | "yearly";

const INCLUDED_MODELS: { id: Ai; name: string }[] = [
  { id: "openai", name: "GPT 6.3 Astra" },
  { id: "claude", name: "Opus 5.6" },
  { id: "claude", name: "Sonnet 5.6" },
  { id: "gemini", name: "Gemini Neon" },
  { id: "gemini", name: "Gemini Helium" },
];

type Plan = {
  id: "free" | "pro" | "max";
  name: string;
  priceMonthly: number;
  priceYearly?: number;
  per: string;
  blurb: string;
  badge?: string;
  featured?: boolean;
  trialDays?: number;
  creditUsd?: number;
  points: string[];
};

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    per: "/ forever",
    blurb: "Unlimited bots on your own machine, with the AI plans you already pay for.",
    badge: "Open source",
    points: [
      "Every feature unlocked, zero token markup",
      "Controls your browser, desktop apps, and SSH servers",
      "Message from Telegram, Slack, Discord, or Matrix",
      "Open source on GitHub, runs locally",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 20,
    priceYearly: 200,
    per: "/ month",
    blurb: "A 24/7 cloud computer with $50/mo of frontier AI already wired in.",
    badge: "7-day free trial",
    featured: true,
    trialDays: 7,
    creditUsd: 50,
    points: [
      "Everything in Free",
      "Runs 24/7 while your laptop is closed",
      "Live desktop, file editor, and HTTPS previews in any browser",
      "All 8 channels: Telegram, Slack, Teams, WhatsApp & webhooks",
    ],
  },
  {
    id: "max",
    name: "Max",
    priceMonthly: 100,
    priceYearly: 1000,
    per: "/ month",
    blurb: "Heavy all-day automation with $250/mo of frontier AI included.",
    creditUsd: 250,
    points: [
      "Everything in Pro",
      "5x monthly AI allowance ($250 across all included models)",
      "Built for parallel bots, group chats, and non-stop schedules",
      "Runs 24/7 from any browser or phone",
    ],
  },
];

const PLANS_ZH: Plan[] = [
  {
    id: "free",
    name: "免费版",
    priceMonthly: 0,
    per: "/ 永久免费",
    blurb: "开源桌面应用，运行在你自己的电脑上。",
    badge: "开源",
    points: [
      "全部功能开放，无使用限制",
      "直接操控你的服务器与桌面应用",
      "通过 Telegram、Discord、Slack 或 Matrix 发消息",
      "源码托管在 GitHub",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 20,
    priceYearly: 200,
    per: "/ 月",
    blurb: "专属云电脑，内置前沿 AI 模型额度。",
    badge: "7 天免费试用",
    featured: true,
    trialDays: 7,
    creditUsd: 50,
    points: ["包含免费版全部功能", "电脑关机也照常在云端运行", "任意浏览器打开即用", "机器人全天候 24/7 在线"],
  },
  {
    id: "max",
    name: "Max",
    priceMonthly: 100,
    priceYearly: 1000,
    per: "/ 月",
    blurb: "适合全天候高强度运行，5 倍 AI 额度。",
    creditUsd: 250,
    points: ["包含 Pro 全部功能", "每月 5 倍 AI 额度", "电脑关机也照常在云端运行", "机器人全天候 24/7 在线"],
  },
];

function formatDollars(amount: number): string {
  return Number.isInteger(amount) ? `$${amount.toLocaleString("en-US")}` : `$${amount.toFixed(2)}`;
}

const SPEC = "2 cores · 4 GB RAM";

/** Brand mark for OpenAI, Claude (orange), or Gemini (gradient spark). */
export function AiMark({ ai, size = 18, className = "" }: { ai: Ai; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  if (ai === "openai") return <BrandIcon name="openai" size={size} className={`shrink-0 text-fg ${className}`} />;
  if (ai === "claude") return <BrandIcon name="claude" size={size} className={`shrink-0 text-[#d97757] ${className}`} />;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#4796e3" />
          <stop offset="0.55" stopColor="#9177c7" />
          <stop offset="1" stopColor="#ca6673" />
        </linearGradient>
      </defs>
      <path d={brandPaths.gemini} fill={`url(#g${id})`} />
    </svg>
  );
}

function Check() {
  return (
    <span className="mt-[3px] shrink-0 text-fg/80">
      <Icon icon={Tick02Icon} size={15} strokeWidth={2.2} />
    </span>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-subtle">{children}</p>;
}

/** Two billing cycle options under one pill that slides to the picked one. */
function BillingSwitch({
  cycle,
  onChange,
  zh,
}: {
  cycle: BillingCycle;
  onChange: (c: BillingCycle) => void;
  zh: boolean;
}) {
  const buttons = useRef<Partial<Record<BillingCycle, HTMLButtonElement | null>>>({});
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  // Slide only after the first placement, so the pill doesn't glide in from the left on load.
  const [glide, setGlide] = useState(false);

  useLayoutEffect(() => {
    const place = () => {
      const b = buttons.current[cycle];
      if (b) setPill({ x: b.offsetLeft, w: b.offsetWidth });
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [cycle]);

  useEffect(() => {
    if (!pill || glide) return;
    const id = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(id);
  }, [pill, glide]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="radiogroup"
        aria-label={zh ? "计费周期" : "Billing cycle"}
        className="relative inline-flex rounded-full bg-control p-1"
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 left-0 h-10 rounded-full bg-fg ${
            glide ? "transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]" : ""
          }`}
          style={pill ? { width: pill.w, transform: `translateX(${pill.x}px)` } : { opacity: 0 }}
        />
        {(["monthly", "yearly"] as const).map((c) => {
          const active = cycle === c;
          return (
            <button
              key={c}
              ref={(n) => {
                buttons.current[c] = n;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(c)}
              className={`relative inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14.5px] font-medium transition-colors duration-300 ${
                active ? `text-bg ${pill ? "" : "bg-fg"}` : "text-muted hover:text-fg"
              }`}
            >
              <span>{c === "monthly" ? (zh ? "按月" : "Monthly") : zh ? "按年" : "Yearly"}</span>
              {c === "yearly" ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[12px] font-medium transition-colors duration-300 ${
                    active ? "bg-bg/15 text-bg" : "bg-fg/10 text-fg/80"
                  }`}
                >
                  {zh ? "赠送 2 个月" : "2 months free"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Cta({ plan, cycle, zh }: { plan: Plan; cycle: BillingCycle; zh: boolean }) {
  const os = useOS();
  const base =
    "flex h-11 w-full items-center justify-center rounded-full text-[14.5px] font-medium transition-colors duration-200";
  if (plan.id === "free") {
    const build = os ? primaryBuild[os] : null;
    return (
      <a href={build ? downloadUrl(build.file) : site.latest} data-press className={`${base} bg-fg text-bg hover:bg-fg/85`}>
        {os ? (zh ? `下载 ${osLabel[os]} 版` : `Download for ${osLabel[os]}`) : zh ? "下载" : "Download"}
      </a>
    );
  }
  const href = `${site.cloud}?billing=upgrade&cycle=${cycle}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-press
      className={`${base} ${
        plan.featured
          ? "bg-fg text-bg hover:bg-fg/88"
          : "bg-control text-fg hover:bg-control-hover"
      }`}
    >
      {plan.trialDays
        ? zh
          ? `开始 ${plan.trialDays} 天免费试用`
          : `Start ${plan.trialDays}-day free trial`
        : zh
          ? `选择 ${plan.name}`
          : `Start with ${plan.name}`}
    </a>
  );
}

function Card({ plan, cycle, zh }: { plan: Plan; cycle: BillingCycle; zh: boolean }) {
  const isPaid = plan.priceMonthly > 0;
  const yearlyTotal = plan.priceYearly ?? plan.priceMonthly * 10;
  const displayPrice =
    !isPaid
      ? "$0"
      : cycle === "yearly"
        ? formatDollars(Math.round((yearlyTotal / 12) * 100) / 100)
        : formatDollars(plan.priceMonthly);

  return (
    <article
      data-plan
      className={`matte-card relative flex flex-col p-6 sm:p-7 ${
        plan.featured ? "ring-1 ring-fg/25" : ""
      }`}
    >
      <div className="flex h-7 items-center justify-between gap-3">
        <h2 className="text-[24px] leading-none font-medium tracking-[-0.02em]">{plan.name}</h2>
        {plan.badge ? (
          <span
            className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${
              plan.featured ? "bg-fg text-bg" : "bg-control text-muted"
            }`}
          >
            {plan.badge}
          </span>
        ) : null}
      </div>

      <div data-price={isPaid ? "" : undefined} className="mt-8">
        <p className="flex items-end gap-2.5">
          <span className="font-display text-[60px] leading-[0.85] font-medium tracking-[-0.05em] tabular-nums">
            {displayPrice}
          </span>
          <span className="pb-0.5 text-[15px] text-muted">{plan.per}</span>
          {isPaid && cycle === "yearly" ? (
            <span className="pb-0.5 text-[15px] text-subtle line-through tabular-nums">
              {formatDollars(plan.priceMonthly)}
            </span>
          ) : null}
        </p>
        <p className="mt-2.5 text-[13px] text-subtle tabular-nums">
          {!isPaid
            ? zh
              ? "无需账号或银行卡"
              : "No account or card needed"
            : plan.trialDays
              ? cycle === "yearly"
                ? zh
                  ? `${plan.trialDays} 天免费试用 · 之后按年 ${formatDollars(yearlyTotal)} · 赠送 2 个月`
                  : `${plan.trialDays}-day free trial · then ${formatDollars(yearlyTotal)}/yr · 2 months free`
                : zh
                  ? `${plan.trialDays} 天免费试用 · 之后按月 ${formatDollars(plan.priceMonthly)} · 随时取消`
                  : `${plan.trialDays}-day free trial · then ${formatDollars(plan.priceMonthly)}/mo · cancel anytime`
              : cycle === "yearly"
                ? zh
                  ? `按年支付 ${formatDollars(yearlyTotal)} · 赠送 2 个月`
                  : `Billed ${formatDollars(yearlyTotal)} yearly · 2 months free`
                : zh
                  ? "按月计费 · 随时取消"
                  : "Billed monthly · cancel anytime"}
        </p>
      </div>
      <p className="mt-3 text-[15px] leading-snug text-muted">{plan.blurb}</p>

      <div className="mt-7">
        <Cta plan={plan} cycle={cycle} zh={zh} />
      </div>

      {/* The AI */}
      <div className="mt-6 rounded-2xl bg-bg/70 p-4 dark:bg-[#131315]">
        {plan.creditUsd ? (
          <>
            <Label>{zh ? "每月包含" : "Included every month"}</Label>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-display text-[30px] leading-none font-medium tracking-[-0.035em] tabular-nums">
                ${plan.creditUsd}
              </span>
              <span className="text-[14.5px] text-muted">{zh ? "AI 额度" : "worth of AI credits"}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {INCLUDED_MODELS.map((m) => (
                <span
                  key={m.name}
                  className="inline-flex items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 text-[12px] font-medium text-fg/90 dark:bg-[#1c1c1e]"
                >
                  <AiMark ai={m.id} size={13} />
                  <span>{m.name}</span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <>
            <Label>{zh ? "自带 AI 账号" : "Bring your own AI"}</Label>
            <div className="mt-3 flex h-7 items-center gap-3">
              <BrandIcon name="grok" size={20} className="text-fg" />
              <AiMark ai="openai" size={20} />
              <AiMark ai="claude" size={20} />
              <AiMark ai="gemini" size={20} />
              <BrandIcon name="ollama" size={20} className="text-fg" />
              <span className="text-[13px] text-subtle">{zh ? "及更多" : "and more"}</span>
            </div>
            <p className="mt-3 text-[12.5px] text-subtle">
              {zh ? "直接使用你已付费的 AI 订阅账号。" : "Use the accounts you already pay for."}
            </p>
          </>
        )}
      </div>

      {/* The computer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-bg/70 px-4 py-3 dark:bg-[#131315]">
        <span className="flex items-center gap-2 text-[14px] whitespace-nowrap">
          <Icon icon={plan.creditUsd ? CloudIcon : ComputerIcon} size={16} strokeWidth={1.8} className="text-muted" />
          {plan.creditUsd ? (zh ? "云电脑" : "Cloud computer") : zh ? "你自己的电脑" : "Your own computer"}
        </span>
        <span className="text-[13px] whitespace-nowrap text-muted">
          {plan.creditUsd ? (zh ? "2 核 · 4 GB 内存" : SPEC) : "Windows, Mac, Linux"}
        </span>
      </div>

      <ul className="mt-6 space-y-3 border-t border-line pt-6">
        {plan.points.map((p) => (
          <li key={p} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-fg/90">
            <Check />
            <span>{p}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** The billing switch and three plan cards, as on /pricing, /cloud and the homepage. */
export function PlanCards({
  className = "",
  locale = "en",
  immediate = false,
}: {
  className?: string;
  locale?: SiteLocale;
  immediate?: boolean;
}) {
  const zh = locale === "zh";
  const plans = zh ? PLANS_ZH : PLANS;
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const root = useRef<HTMLDivElement>(null);
  const didMount = useRef(false);

  useGSAP(
    () => {
      if (prefersReducedMotion() || immediate) return;
      gsap.from(["[data-pp-switch]", "[data-plan]"], {
        y: 24,
        autoAlpha: 0,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.08,
        scrollTrigger: { trigger: root.current, start: "top 85%", once: true },
      });
    },
    { scope: root },
  );

  useGSAP(
    () => {
      if (!didMount.current) {
        didMount.current = true;
        return;
      }
      if (prefersReducedMotion()) return;
      gsap.fromTo("[data-price]", { y: 6, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: "power2.out" });
    },
    { scope: root, dependencies: [cycle], revertOnUpdate: false },
  );

  return (
    <div ref={root} className={className}>
      <div data-pp-switch className="flex justify-center">
        <BillingSwitch cycle={cycle} onChange={setCycle} zh={zh} />
      </div>
      <div className="mx-auto mt-10 grid max-w-[1240px] gap-4 lg:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id} plan={p} cycle={cycle} zh={zh} />
        ))}
      </div>
    </div>
  );
}

export function PricingPlans({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <div className="pt-8 pb-12 sm:pt-12 sm:pb-16">
      <div className="pricing-hero-card mx-auto max-w-[1240px]">
        <div className="relative z-10 px-7 pt-10 pb-9 sm:px-14 sm:pt-14 sm:pb-12">
          <p className="text-[13px] font-medium text-white/75">{zh ? "定价" : "Pricing"}</p>
          <h1 className="mt-4 max-w-[700px] font-display text-[42px] leading-[1.03] font-medium tracking-[-0.04em] text-balance sm:text-[60px]">
            <span className="block text-white">{zh ? "全天候在线的 AI 操作员，" : "An always-on operator,"}</span>
            <span className="block text-white/65">{zh ? "按普通软件定价。" : "priced like software."}</span>
          </h1>
          <p className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-white/82 sm:text-[17.5px]">
            {zh ? (
              <>
                <strong className="font-semibold text-white">免费开始，无需绑卡。</strong>
                在自己的电脑上无限运行机器人且零加价，或升级云端版获得 7×24 云电脑和每月 $50 前沿 AI 额度。
              </>
            ) : (
              <>
                <strong className="font-semibold text-white">Start free, no card.</strong> Run unlimited bots on your own
                machine with zero markup, or add a 24/7 cloud computer and $50/mo of frontier AI.
              </>
            )}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.1] bg-black/30 px-7 py-4 text-[13.5px] backdrop-blur-xs sm:px-14">
          <p className="text-white/75">
            {zh ? (
              <>
                雇一位全职助理或初级运维每月大约需要 <strong className="font-semibold text-white">$5,000</strong>。
              </>
            ) : (
              <>
                A full-time assistant or junior ops hire runs about <strong className="font-semibold text-white">$5,000</strong> a month.
              </>
            )}
          </p>
          <a
            href={localePath(locale, "/#features")}
            className="inline-flex items-center gap-1.5 font-medium text-white/90 transition-colors hover:text-white"
          >
            <span>{zh ? "看看 Acestes 能做什么" : "See what Acestes does"}</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>

      <PlanCards locale={locale} immediate className="mt-10" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compare plans                                                       */
/* ------------------------------------------------------------------ */

type Cell = boolean | ReactNode;

function Credit({ amount, zh = false }: { amount: number; zh?: boolean }) {
  return (
    <div className="space-y-1.5">
      <span className="inline-flex items-center gap-1.5 font-medium text-fg tabular-nums">
        <span>${amount}</span>
        <span className="inline-flex items-center gap-1">
          <AiMark ai="openai" size={13} />
          <AiMark ai="claude" size={13} />
          <AiMark ai="gemini" size={13} />
        </span>
      </span>
      <span className="block text-[12px] text-subtle">
        {zh
          ? "GPT 6.3 Astra、Opus 5.6、Sonnet 5.6、Gemini Neon 或 Gemini Helium（自由混用）"
          : "GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium (mix & match)"}
      </span>
    </div>
  );
}

const GROUPS: { title: string; rows: [string, Cell, Cell, Cell][] }[] = [
  {
    title: "AI",
    rows: [
      ["Use your own AI accounts", true, true, true],
      ["AI included every month", false, <Credit amount={50} />, <Credit amount={250} />],
    ],
  },
  {
    title: "Computer",
    rows: [
      ["Runs on your own computer", true, true, true],
      ["Cloud computer", false, "2 cores, 4 GB RAM", "2 cores, 4 GB RAM"],
      ["Works while your computer is off", false, true, true],
      ["Use it from any browser", false, true, true],
    ],
  },
  {
    title: "What it does",
    rows: [
      ["Servers, desktop apps and other computers", true, true, true],
      ["Telegram, Discord, Slack and Matrix", true, true, true],
      ["Source code on GitHub", true, true, true],
    ],
  },
];

const GROUPS_ZH: { title: string; rows: [string, Cell, Cell, Cell][] }[] = [
  {
    title: "AI 模型",
    rows: [
      ["使用你自己的 AI 账号", true, true, true],
      ["每月内置前沿 AI 额度", false, <Credit amount={50} zh />, <Credit amount={250} zh />],
    ],
  },
  {
    title: "运行环境",
    rows: [
      ["在你自己的电脑上运行", true, true, true],
      ["专属云电脑", false, "2 核，4 GB 内存", "2 核，4 GB 内存"],
      ["电脑关机后继续运行", false, true, true],
      ["任意浏览器打开使用", false, true, true],
    ],
  },
  {
    title: "核心能力",
    rows: [
      ["操作服务器、桌面应用与其他电脑", true, true, true],
      ["Telegram、Discord、Slack 与 Matrix", true, true, true],
      ["GitHub 公开源码", true, true, true],
    ],
  },
];

function Value({ v, zh = false }: { v: Cell; zh?: boolean }) {
  if (v === true)
    return (
      <span className="text-fg">
        <Icon icon={Tick02Icon} size={16} strokeWidth={2} />
        <span className="sr-only">{zh ? "包含" : "Included"}</span>
      </span>
    );
  if (v === false)
    return (
      <span className="block h-px w-3 bg-subtle/60">
        <span className="sr-only">{zh ? "不包含" : "Not included"}</span>
      </span>
    );
  return <span className="text-[14px] text-fg">{v}</span>;
}

export function ComparePlans({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const planList = zh ? PLANS_ZH : PLANS;
  const groups = zh ? GROUPS_ZH : GROUPS;
  const cols = planList.map((p) => ({
    name: p.name,
    priceMonthly: p.priceMonthly,
    priceYearly: p.priceYearly,
    featured: p.featured,
    trialDays: p.trialDays,
  }));
  return (
    <div className="px-4 py-14 sm:px-10 sm:py-20">
      <h2 className="font-display text-[32px] leading-none font-medium tracking-[-0.03em] sm:text-[40px]">
        {zh ? "套餐对比" : "Compare plans"}
      </h2>

      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-fg/25">
              <th scope="col" className="w-[37%] pb-5" />
              {cols.map((c) => (
                <th
                  key={c.name}
                  scope="col"
                  className={`w-[21%] px-4 pb-5 align-bottom ${c.featured ? "rounded-t-2xl bg-panel pt-5" : ""}`}
                >
                  <span className="block text-[16px] font-medium">{c.name}</span>
                  {c.trialDays ? (
                    <span className="mt-1 inline-block rounded-full bg-fg px-2 py-0.5 text-[11.5px] font-medium text-bg">
                      {zh ? `${c.trialDays} 天免费试用` : `${c.trialDays}-day free trial`}
                    </span>
                  ) : null}
                  <span className="mt-1 block text-[14px] font-normal text-muted tabular-nums">
                    {formatDollars(c.priceMonthly)}
                    {c.priceMonthly === 0 ? "" : zh ? "/月" : "/month"}
                  </span>
                  {c.priceYearly ? (
                    <span className="mt-0.5 block text-[12px] font-normal text-subtle tabular-nums">
                      {zh
                        ? `或 ${formatDollars(c.priceYearly)}/年（省 2 个月）`
                        : `or ${formatDollars(c.priceYearly)}/year (2 months free)`}
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.title}>
              <tr>
                <th colSpan={1} scope="colgroup" className="pt-9 pb-3 text-[13px] font-medium text-subtle">
                  {g.title}
                </th>
                {cols.map((c) => (
                  <td key={c.name} className={c.featured ? "bg-panel" : ""} />
                ))}
              </tr>
              {g.rows.map(([label, ...vals]) => (
                <tr key={label} className="border-t border-line">
                  <th scope="row" className="py-4 pr-4 text-[14.5px] font-normal text-fg/90">
                    {label}
                  </th>
                  {vals.map((v, i) => (
                    <td key={cols[i].name} className={`px-4 py-4 ${cols[i].featured ? "bg-panel" : ""}`}>
                      <Value v={v} zh={zh} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}
