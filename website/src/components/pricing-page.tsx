"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CloudIcon, ComputerIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { brandPaths } from "@/lib/brand-paths";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { downloadUrl, osLabel, primaryBuild, site } from "@/lib/site";
import { useOS } from "@/lib/use-client-info";
import { BrandIcon, Icon } from "./icon";

/*
 * The pricing page: Free (the open source app on your own computer), and two
 * cloud plans that come with a cloud computer and a monthly amount of Claude
 * or Gemini. One switch at the top picks which AI the cloud prices show.
 */

type Ai = "claude" | "gemini";

const AI_NAME: Record<Ai, string> = { claude: "Claude Opus 5.5", gemini: "Gemini Neon" };

type Plan = {
  id: "free" | "pro" | "max";
  name: string;
  price: string;
  per: string;
  blurb: string;
  badge?: string;
  featured?: boolean;
  credit?: Record<Ai, number>;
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
    credit: { claude: 50, gemini: 60 },
    points: ["Everything in Free", "Works while your computer is off", "Use it from any browser", "Bots online 24/7"],
  },
  {
    id: "max",
    name: "Max",
    price: "$100",
    per: "/ month",
    blurb: "For running it all day, with five times the AI.",
    credit: { claude: 250, gemini: 300 },
    points: ["Everything in Pro", "Five times the AI each month", "Works while your computer is off", "Bots online 24/7"],
  },
];

const SPEC = "2 cores · 4 GB RAM";

/** The Claude mark in Claude orange, or the Gemini spark in its gradient. */
export function AiMark({ ai, size = 18, className = "" }: { ai: Ai; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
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

/** Two options under one pill that slides to the picked one. */
function Switch({ ai, onChange }: { ai: Ai; onChange: (ai: Ai) => void }) {
  const buttons = useRef<Partial<Record<Ai, HTMLButtonElement | null>>>({});
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  // Slide only after the first placement, so the pill doesn't glide in from the left on load.
  const [glide, setGlide] = useState(false);

  useLayoutEffect(() => {
    const place = () => {
      const b = buttons.current[ai];
      if (b) setPill({ x: b.offsetLeft, w: b.offsetWidth });
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [ai]);

  useEffect(() => {
    if (!pill || glide) return;
    const id = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(id);
  }, [pill, glide]);

  return (
    <div className="flex flex-col items-center gap-3">
      <Label>AI included with cloud plans</Label>
      <div
        role="radiogroup"
        aria-label="AI included with cloud plans"
        className="relative inline-flex rounded-full border border-line bg-panel p-1"
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 left-0 h-10 rounded-full bg-fg ${
            glide ? "transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]" : ""
          }`}
          style={pill ? { width: pill.w, transform: `translateX(${pill.x}px)` } : { opacity: 0 }}
        />
        {(["claude", "gemini"] as const).map((a) => (
          <button
            key={a}
            ref={(n) => {
              buttons.current[a] = n;
            }}
            type="button"
            role="radio"
            aria-checked={ai === a}
            onClick={() => onChange(a)}
            className={`relative inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14.5px] font-medium transition-colors duration-300 ${
              ai === a ? `text-bg ${pill ? "" : "bg-fg"}` : "text-muted hover:text-fg"
            }`}
          >
            <AiMark ai={a} size={17} />
            {AI_NAME[a]}
          </button>
        ))}
      </div>
    </div>
  );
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

function Card({ plan, ai, onAi }: { plan: Plan; ai: Ai; onAi: (ai: Ai) => void }) {
  const other: Ai = ai === "claude" ? "gemini" : "claude";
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
        {plan.credit ? (
          <>
            <Label>Included every month</Label>
            <div data-credit className="mt-3 flex items-center gap-2.5">
              <AiMark ai={ai} size={24} />
              <span className="font-display text-[28px] leading-none font-medium tracking-[-0.035em] tabular-nums">
                ${plan.credit[ai]}
              </span>
              <span className="text-[15px] text-muted">of {AI_NAME[ai]}</span>
            </div>
            <button
              type="button"
              onClick={() => onAi(other)}
              className="mt-2.5 inline-flex items-center gap-1.5 text-[12.5px] text-subtle transition-colors hover:text-fg"
            >
              or ${plan.credit[other]} of {AI_NAME[other]}
              <AiMark ai={other} size={12} />
            </button>
          </>
        ) : (
          <>
            <Label>Bring your own AI</Label>
            <div className="mt-3 flex h-7 items-center gap-3">
              <BrandIcon name="grok" size={20} className="text-fg" />
              <AiMark ai="claude" size={20} />
              <BrandIcon name="openai" size={20} className="text-fg" />
              <AiMark ai="gemini" size={20} />
              <BrandIcon name="ollama" size={20} className="text-fg" />
              <span className="text-[13px] text-subtle">and more</span>
            </div>
            <p className="mt-2.5 text-[12.5px] text-subtle">Use the accounts you already pay for.</p>
          </>
        )}
      </div>

      {/* The computer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line px-4 py-3">
        <span className="flex items-center gap-2 text-[14px] whitespace-nowrap">
          <Icon icon={plan.credit ? CloudIcon : ComputerIcon} size={16} strokeWidth={1.8} className="text-muted" />
          {plan.credit ? "Cloud computer" : "Your own computer"}
        </span>
        <span className="text-[13px] whitespace-nowrap text-muted">
          {plan.credit ? SPEC : "Windows, Mac, Linux"}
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

/** The AI switch and the three plan cards, as on /pricing and the homepage. */
export function PlanCards({ className = "" }: { className?: string }) {
  const [ai, setAi] = useState<Ai>("claude");
  const root = useRef<HTMLDivElement>(null);

  // The switch and the plans rise in once, when they come into view.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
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

  // The amounts flip when the AI changes.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo("[data-credit]", { y: 6, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: "power2.out" });
    },
    { scope: root, dependencies: [ai], revertOnUpdate: false },
  );

  return (
    <div ref={root} className={className}>
      <div data-pp-switch className="flex justify-center">
        <Switch ai={ai} onChange={setAi} />
      </div>
      <div className="mx-auto mt-12 grid max-w-[1240px] gap-4 lg:grid-cols-3">
        {PLANS.map((p) => (
          <Card key={p.id} plan={p} ai={ai} onAi={setAi} />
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
        <p data-pp-fade className="mx-auto mt-5 max-w-[540px] text-[17px] leading-relaxed text-muted">
          Free and open source on your computer. Or give it a computer in the cloud, with AI included.
        </p>
      </div>
      <PlanCards className="mt-10" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compare plans                                                       */
/* ------------------------------------------------------------------ */

type Cell = boolean | ReactNode;

function Credit({ claude, gemini }: { claude: number; gemini: number }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <AiMark ai="claude" size={14} />${claude}
      <span className="text-subtle">or</span>
      <AiMark ai="gemini" size={14} />${gemini}
    </span>
  );
}

const GROUPS: { title: string; rows: [string, Cell, Cell, Cell][] }[] = [
  {
    title: "AI",
    rows: [
      ["Use your own AI accounts", true, true, true],
      ["AI included every month", false, <Credit claude={50} gemini={60} />, <Credit claude={250} gemini={300} />],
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
