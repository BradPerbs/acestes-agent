"use client";

import { useId, useRef, type ReactNode } from "react";
import { CloudIcon, ComputerIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { brandPaths } from "@/lib/brand-paths";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { downloadUrl, osLabel, primaryBuild, site } from "@/lib/site";
import { useOS } from "@/lib/use-client-info";
import { BrandIcon, Icon } from "./icon";

/*
 * The pricing section and /pricing page: Free (the open source app on your own
 * computer), and two cloud plans that come with a cloud computer and a shared
 * monthly allowance ($50 on Pro, $250 on Max) usable across GPT 6.3 Astra,
 * Opus 5.5 and Gemini Neon (mix and match freely).
 */

type Ai = "openai" | "claude" | "gemini";

const INCLUDED_MODELS: { id: Ai; name: string }[] = [
  { id: "openai", name: "GPT 6.3 Astra" },
  { id: "claude", name: "Opus 5.5" },
  { id: "gemini", name: "Gemini Neon" },
];

type Plan = {
  id: "free" | "pro" | "max";
  name: string;
  price: string;
  per: string;
  blurb: string;
  badge?: string;
  featured?: boolean;
  creditUsd?: number;
  points: string[];
};

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    per: "/ forever",
    blurb: "The open source app, on your own computer.",
    badge: "Open source",
    points: [
      "Every feature, no limits",
      "Works on your servers and apps",
      "Message it from Telegram, Discord, Slack or Matrix",
      "Source code on GitHub",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$20",
    per: "/ month",
    blurb: "Its own computer in the cloud, with AI included.",
    badge: "Recommended",
    featured: true,
    creditUsd: 50,
    points: ["Everything in Free", "Works while your computer is off", "Use it from any browser", "Bots online 24/7"],
  },
  {
    id: "max",
    name: "Max",
    price: "$100",
    per: "/ month",
    blurb: "For running it all day, with five times the AI.",
    creditUsd: 250,
    points: ["Everything in Pro", "Five times the AI each month", "Works while your computer is off", "Bots online 24/7"],
  },
];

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
    <span className="mt-[3px] shrink-0 text-accent">
      <Icon icon={Tick02Icon} size={15} strokeWidth={2.2} />
    </span>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-subtle">{children}</p>;
}

function Cta({ plan }: { plan: Plan }) {
  const os = useOS();
  const base =
    "flex h-11 w-full items-center justify-center rounded-full text-[14.5px] font-medium transition-colors duration-200";
  if (plan.id === "free") {
    const build = os ? primaryBuild[os] : null;
    return (
      <a href={build ? downloadUrl(build.file) : site.latest} data-press className={`${base} bg-fg text-bg hover:bg-fg/85`}>
        {os ? `Download for ${osLabel[os]}` : "Download"}
      </a>
    );
  }
  return (
    <a
      href={site.cloud}
      target="_blank"
      rel="noopener noreferrer"
      data-press
      className={`${base} ${
        plan.featured
          ? "bg-accent-strong text-white hover:bg-[color-mix(in_oklab,var(--accent-strong)_88%,white)]"
          : "border border-line text-fg hover:border-fg/35 hover:bg-panel-2"
      }`}
    >
      Start with {plan.name}
    </a>
  );
}

function Card({ plan }: { plan: Plan }) {
  return (
    <article
      data-plan
      className={`relative flex flex-col rounded-2xl border p-6 sm:p-7 ${
        plan.featured
          ? "border-accent/55 bg-panel/70 shadow-[0_30px_80px_-40px_color-mix(in_oklab,var(--accent)_55%,transparent)]"
          : "border-line bg-panel/30"
      }`}
    >
      <div className="flex h-7 items-center justify-between gap-3">
        <h2 className="text-[24px] leading-none font-medium tracking-[-0.02em]">{plan.name}</h2>
        {plan.badge ? (
          <span
            className={`rounded-full px-2.5 py-1 text-[12.5px] font-medium ${
              plan.featured ? "bg-accent/15 text-accent" : "bg-fg/[0.06] text-muted"
            }`}
          >
            {plan.badge}
          </span>
        ) : null}
      </div>

      <p className="mt-8 flex items-end gap-2.5">
        <span className="font-display text-[60px] leading-[0.85] font-medium tracking-[-0.05em]">{plan.price}</span>
        <span className="pb-0.5 text-[15px] text-muted">{plan.per}</span>
      </p>
      <p className="mt-4 text-[15px] leading-snug text-muted">{plan.blurb}</p>

      <div className="mt-7">
        <Cta plan={plan} />
      </div>

      {/* The AI */}
      <div className="mt-6 rounded-xl border border-line bg-bg/60 p-4">
        {plan.creditUsd ? (
          <>
            <Label>Included every month</Label>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-display text-[30px] leading-none font-medium tracking-[-0.035em] tabular-nums">
                ${plan.creditUsd}
              </span>
              <span className="text-[14.5px] text-muted">worth of AI credits</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {INCLUDED_MODELS.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/70 px-2.5 py-1 text-[12px] font-medium text-fg/90"
                >
                  <AiMark ai={m.id} size={13} />
                  <span>{m.name}</span>
                </span>
              ))}
            </div>
            <p className="mt-2.5 text-[12.5px] text-subtle">Pick whichever you want, or mix and match.</p>
          </>
        ) : (
          <>
            <Label>Bring your own AI</Label>
            <div className="mt-3 flex h-7 items-center gap-3">
              <BrandIcon name="grok" size={20} className="text-fg" />
              <AiMark ai="openai" size={20} />
              <AiMark ai="claude" size={20} />
              <AiMark ai="gemini" size={20} />
              <BrandIcon name="ollama" size={20} className="text-fg" />
              <span className="text-[13px] text-subtle">and more</span>
            </div>
            <p className="mt-3 text-[12.5px] text-subtle">Use the accounts you already pay for.</p>
          </>
        )}
      </div>

      {/* The computer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line px-4 py-3">
        <span className="flex items-center gap-2 text-[14px] whitespace-nowrap">
          <Icon icon={plan.creditUsd ? CloudIcon : ComputerIcon} size={16} strokeWidth={1.8} className="text-muted" />
          {plan.creditUsd ? "Cloud computer" : "Your own computer"}
        </span>
        <span className="text-[13px] whitespace-nowrap text-muted">
          {plan.creditUsd ? SPEC : "Windows, Mac, Linux"}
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

/** The three plan cards, as on /pricing, /cloud and the homepage. */
export function PlanCards({ className = "" }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from("[data-plan]", {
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

  return (
    <div ref={root} className={className}>
      <div className="mx-auto grid max-w-[1240px] gap-4 lg:grid-cols-3">
        {PLANS.map((p) => (
          <Card key={p.id} plan={p} />
        ))}
      </div>
    </div>
  );
}

export function PricingPlans() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from("[data-pp-fade]", { y: 14, autoAlpha: 0, duration: 0.7, ease: "power3.out", stagger: 0.08 });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="px-4 pt-16 pb-12 sm:px-8 sm:pt-24 sm:pb-16">
      <div className="text-center">
        <h1
          data-pp-fade
          className="font-display text-[44px] leading-[1.02] font-medium tracking-[-0.04em] text-balance sm:text-[68px]"
        >
          Plans and pricing
        </h1>
        <p data-pp-fade className="mx-auto mt-5 max-w-[580px] text-[17px] leading-relaxed text-muted">
          Free and open source on your computer. Or give it a computer in the cloud, with GPT 6.3 Astra, Opus 5.5 and
          Gemini Neon included.
        </p>
      </div>
      <PlanCards className="mt-12" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compare plans                                                       */
/* ------------------------------------------------------------------ */

type Cell = boolean | ReactNode;

function Credit({ amount }: { amount: number }) {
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
      <span className="block text-[12px] text-subtle">GPT 6.3 Astra, Opus 5.5 or Gemini Neon (mix &amp; match)</span>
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

function Value({ v }: { v: Cell }) {
  if (v === true)
    return (
      <span className="text-fg">
        <Icon icon={Tick02Icon} size={16} strokeWidth={2} />
        <span className="sr-only">Included</span>
      </span>
    );
  if (v === false)
    return (
      <span className="block h-px w-3 bg-subtle/60">
        <span className="sr-only">Not included</span>
      </span>
    );
  return <span className="text-[14px] text-fg">{v}</span>;
}

export function ComparePlans() {
  const cols = PLANS.map((p) => ({ name: p.name, price: p.price, featured: p.featured }));
  return (
    <div className="px-4 py-14 sm:px-10 sm:py-20">
      <h2 className="font-display text-[32px] leading-none font-medium tracking-[-0.03em] sm:text-[40px]">Compare plans</h2>

      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-fg/25">
              <th scope="col" className="w-[37%] pb-5" />
              {cols.map((c) => (
                <th
                  key={c.name}
                  scope="col"
                  className={`w-[21%] px-4 pb-5 align-bottom ${c.featured ? "rounded-t-xl bg-accent/[0.07] pt-5" : ""}`}
                >
                  <span className="block text-[16px] font-medium">{c.name}</span>
                  <span className="mt-1 block text-[14px] font-normal text-muted">
                    {c.price}
                    {c.price === "$0" ? "" : "/month"}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((g) => (
            <tbody key={g.title}>
              <tr>
                <th colSpan={1} scope="colgroup" className="pt-9 pb-3 text-[13px] font-medium text-subtle">
                  {g.title}
                </th>
                {cols.map((c) => (
                  <td key={c.name} className={c.featured ? "bg-accent/[0.07]" : ""} />
                ))}
              </tr>
              {g.rows.map(([label, ...vals]) => (
                <tr key={label} className="border-t border-line">
                  <th scope="row" className="py-4 pr-4 text-[14.5px] font-normal text-fg/90">
                    {label}
                  </th>
                  {vals.map((v, i) => (
                    <td key={cols[i].name} className={`px-4 py-4 ${cols[i].featured ? "bg-accent/[0.07]" : ""}`}>
                      <Value v={v} />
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
