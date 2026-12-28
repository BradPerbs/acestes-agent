"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckmarkCircle02Icon,
  CloudIcon,
  LockPasswordIcon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { BrandName } from "@/lib/brand-paths";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import type { SiteLocale } from "@/lib/i18n";
import { ChannelMark } from "../channel-mark";
import { Section } from "../frame";
import { BrandIcon, Icon } from "../icon";
import { OSIcon } from "../os-icons";
import { StillFace } from "../still-face";

/*
 * "What Acestes does": 6-card asymmetric borderless matte bento showcase
 * with minimal, slightly abstract animated product graphics (radial model rings,
 * signal-flow approval gate, multi-computer topology, converging hub-and-spoke
 * connectors, channel convergence, and 24-hour orbital schedule dial).
 */

type PlanRow = {
  brand: BrandName;
  tint: string;
  ring: string;
  name: string;
  model: string;
  usage: string;
  pct: number;
};

const PLAN_ROWS: PlanRow[] = [
  { brand: "claude", tint: "text-[#d97757]", ring: "#d97757", name: "Claude Code", model: "Opus 5.6", usage: "84% 5h · 62% wk", pct: 84 },
  { brand: "openai", tint: "text-fg", ring: "#a1a1aa", name: "Codex", model: "GPT 6.3 Astra", usage: "96% 5h · 79% wk", pct: 96 },
  { brand: "gemini", tint: "text-[#5b8cff] dark:text-[#7aa7ff]", ring: "#7aa7ff", name: "Antigravity", model: "Gemini Neon", usage: "92% 5h · 88% wk", pct: 92 },
  { brand: "grok", tint: "text-fg", ring: "#a78bfa", name: "SuperGrok", model: "Grok 4.6", usage: "68% 5h · 44% wk", pct: 68 },
  { brand: "ollama", tint: "text-fg", ring: "#34d399", name: "Local Ollama", model: "On your LAN", usage: "Unlimited", pct: 100 },
];

type ConnectorSlug = "gmail" | "slack" | "notion" | "linear" | "github" | "stripe" | "hubspot" | "calendar";

const LEFT_CONNECTORS: { slug: ConnectorSlug; label: string }[] = [
  { slug: "gmail", label: "Gmail" },
  { slug: "slack", label: "Slack" },
  { slug: "notion", label: "Notion" },
  { slug: "linear", label: "Linear" },
];

const RIGHT_CONNECTORS: { slug: ConnectorSlug; label: string }[] = [
  { slug: "github", label: "GitHub" },
  { slug: "stripe", label: "Stripe" },
  { slug: "hubspot", label: "HubSpot" },
  { slug: "calendar", label: "Calendar" },
];

function MiniAppLogo({ slug, size = 17 }: { slug: ConnectorSlug; size?: number }) {
  if (slug === "gmail") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M1.64 20.5h3.82v-9.27L0 7.14v11.72c0 .9.73 1.64 1.64 1.64z" />
        <path fill="#34A853" d="M18.55 20.5h3.82c.9 0 1.64-.73 1.64-1.64V7.14l-5.45 4.09v9.27z" />
        <path fill="#FBBC04" d="M18.55 4.14v7.09L24 7.14V4.95c0-2.02-2.31-3.18-3.93-1.96l-1.52 1.15z" />
        <path fill="#EA4335" d="M5.45 11.23V4.14L12 9.05l6.55-4.91v7.09L12 16.14l-6.55-4.91z" />
        <path fill="#C5221F" d="M0 4.95v2.19l5.45 4.09V4.14L3.93 2.99C2.31 1.78 0 2.93 0 4.95z" />
      </svg>
    );
  }
  if (slug === "slack") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
        <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
        <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
        <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
      </svg>
    );
  }
  if (slug === "calendar") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5.5" y="5.5" width="13" height="13" fill="#FFFFFF" />
        <path fill="#4285F4" d="M18 6V1.5A1.5 1.5 0 0 0 16.5 0h-15A1.5 1.5 0 0 0 0 1.5v16.5h6V6h12z" />
        <path fill="#1967D2" d="M18 0h4.5A1.5 1.5 0 0 1 24 1.5V6h-6V0z" />
        <path fill="#FBBC04" d="M18 6h6v12h-6V6z" />
        <path fill="#34A853" d="M6 18h12v6H6v-6z" />
        <path fill="#188038" d="M0 18h6v6H1.5A1.5 1.5 0 0 1 0 22.5V18z" />
        <path fill="#EA4335" d="M18 18h6l-6 6v-6z" />
      </svg>
    );
  }
  const paths: Record<string, { d: string; fill?: string }> = {
    notion: {
      d: "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
    },
    linear: {
      d: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
      fill: "#5E6AD2",
    },
    github: {
      d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
    },
    stripe: {
      d: "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
      fill: "#635BFF",
    },
    hubspot: {
      d: "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z",
      fill: "#FF7A59",
    },
  };
  const item = paths[slug];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={item?.fill || "currentColor"} className={item?.fill ? undefined : "text-fg"} aria-hidden="true">
      <path d={item?.d} />
    </svg>
  );
}

/** Miniature radial usage ring around each AI plan icon (matching Acestes ContextRing). */
function PlanRing({ pct, color }: { pct: number; color: string }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="17" cy="17" r={r} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="2" />
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c}`}
        className="transition-all duration-700"
      />
    </svg>
  );
}

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [approved, setApproved] = useState(false);
  const [activePlan, setActivePlan] = useState(0);
  const [activeSchedule, setActiveSchedule] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  // Subtle ambient cycling for the active plan and schedule highlight
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    const planTimer = window.setInterval(() => {
      setActivePlan((p) => (p + 1) % PLAN_ROWS.length);
    }, 3200);
    const schedTimer = window.setInterval(() => {
      setActiveSchedule((s) => (s + 1) % 3);
    }, 3600);
    return () => {
      window.clearInterval(planTimer);
      window.clearInterval(schedTimer);
    };
  }, []);

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return;
      const cards = gsap.utils.toArray<HTMLElement>("[data-bento-card]", root.current);
      if (cards.length) {
        gsap.fromTo(
          cards,
          { y: 20, opacity: 0.01 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            ease: "expo.out",
            stagger: 0.08,
            clearProps: "transform,opacity",
            scrollTrigger: { trigger: root.current, start: "top 84%", once: true },
          },
        );
      }
    },
    { scope: root },
  );

  const schedules = zh
    ? [
        { time: "02:30", name: "夜间数据库恢复演练", meta: "14 GB 校验通过" },
        { time: "08:00", name: "每日早报推送", meta: "Telegram · 3 条待办" },
        { time: "每 30 分", name: "GitHub CI 故障排查", meta: "全天候巡检中" },
      ]
    : [
        { time: "02:30", name: "Nightly DB restore", meta: "14 GB verified" },
        { time: "08:00", name: "Morning briefing", meta: "Sent to Telegram" },
        { time: "Every 30m", name: "Failed CI triage", meta: "Watching main" },
      ];

  const currentPlan = PLAN_ROWS[activePlan] ?? PLAN_ROWS[0];

  return (
    <Section id="features" label={zh ? "Acestes 能做什么" : "What Acestes does"}>
      <div className="mb-10 sm:mb-14">
        <h2 className="font-display text-[36px] leading-[1.04] font-medium tracking-[-0.035em] text-fg sm:text-[52px]">
          {zh ? "Acestes 能为你做什么" : "What Acestes does"}
        </h2>
        <p className="mt-3.5 max-w-[600px] text-[17px] leading-relaxed text-muted sm:text-[19px]">
          {zh
            ? "在你自己的桌面端或云电脑上运行，直接接入你已有的 AI 订阅。"
            : "Personal AI bots on your desktop or in the cloud, running on the AI plans you already pay for."}
        </p>
      </div>

      <div ref={root} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ================================================================ */}
        {/* Card 1 (7 cols): Bring your own AI plans — Radial rings + router */}
        {/* ================================================================ */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "直接用你已有的 AI 订阅" : "Bring your own AI plans"}
            </h3>
            <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "桌面端零加价，直接连接 Claude、Codex、Gemini、Grok 或本地 Ollama；云端套餐则内置前沿模型额度。"
                : "Desktop bots run on your Claude, ChatGPT, Gemini, Grok or local Ollama setup with zero markup. Or pick Cloud with models included."}
            </p>
          </div>

          <div className="relative mt-7 flex flex-col gap-3">
            {/* Clean borderless plan rows with radial rings */}
            <div className="relative space-y-1.5 [mask-image:linear-gradient(to_bottom,#000_78%,transparent_100%)] pb-4">
              {PLAN_ROWS.map((row, idx) => {
                const isActive = idx === activePlan;
                return (
                  <button
                    key={row.name}
                    type="button"
                    onClick={() => setActivePlan(idx)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-left transition-all duration-300 ${
                      isActive
                        ? "bg-fg/[0.07] shadow-[inset_0_0_0_1px_var(--line)]"
                        : "bg-transparent hover:bg-fg/[0.035]"
                    }`}
                  >
                    <span className="relative grid size-[34px] shrink-0 place-items-center">
                      <PlanRing pct={row.pct} color={row.ring} />
                      <BrandIcon name={row.brand} size={14} className={row.tint} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-fg">{row.name}</span>
                      <span className="block truncate text-[11.5px] text-subtle">{row.model}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11.5px] text-muted tabular-nums">{row.usage}</span>
                    <span
                      className={`grid size-4 shrink-0 place-items-center transition-opacity duration-300 ${
                        isActive ? "opacity-100 text-fg" : "opacity-0"
                      }`}
                    >
                      <Icon icon={Tick02Icon} size={13} strokeWidth={2.2} />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Floating mini composer pill anchored below */}
            <div className="relative z-10 -mt-5 flex items-center justify-between gap-3 rounded-full bg-bg/90 px-4 py-2.5 shadow-[inset_0_0_0_1px_var(--line),0_12px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md dark:bg-[#131315]/95">
              <span className="flex items-center gap-2 text-[12.5px] text-muted">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                <span className="truncate">{zh ? "桌面端 0 抽成 · 随时切换" : "Zero markup · Switch anytime"}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-control px-3 py-1 text-[12px] font-medium text-fg">
                <BrandIcon name={currentPlan.brand} size={12} className={currentPlan.tint} />
                <span>{currentPlan.model}</span>
              </span>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 2 (5 cols): Approval Gate + One-Way Secret Vault            */}
        {/* ================================================================ */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-5">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "只在关键时刻请你拍板" : "You only see what needs you"}
            </h3>
            <p className="mt-2 max-w-[40ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "常规操作静默完成，敏感变更先弹审批卡片；密钥单向加密，模型永远看不到明文。"
                : "Routine work finishes quietly. Sensitive changes pause at an approval card, and secrets stay masked."}
            </p>
          </div>

          <div className="relative mt-6 flex flex-1 flex-col items-center justify-center">
            {/* Abstract vertical signal traces flowing into and out of the gate */}
            <svg
              viewBox="0 0 320 72"
              className="pointer-events-none h-[52px] w-full max-w-[300px]"
              fill="none"
              aria-hidden="true"
            >
              <path d="M56 0 C56 36, 160 28, 160 72" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M160 0 L160 72" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M264 0 C264 36, 160 28, 160 72" stroke="var(--line)" strokeWidth="1.2" />
              <path
                d="M56 0 C56 36, 160 28, 160 72"
                stroke="#a78bfa"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="signal-pulse"
              />
              <path
                d="M264 0 C264 36, 160 28, 160 72"
                stroke="#a78bfa"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="signal-pulse"
                style={{ animationDelay: "1.6s" }}
              />
            </svg>

            {/* Elevated matte approval gate card */}
            <div className="w-full rounded-[22px] bg-bg/90 p-4 shadow-[inset_0_0_0_1px_var(--line),0_18px_40px_-16px_rgba(0,0,0,0.55)] dark:bg-[#131315]">
              <div className="flex items-center gap-2.5">
                <StillFace shape="hex" from="#0284C7" to="#38BDF8" size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-fg">
                    {zh ? "轮换生产环境 Stripe 密钥" : "Rotate prod-1 webhook secret"}
                  </p>
                  <p className="truncate text-[11.5px] text-subtle">Palinurus · prod-1</p>
                </div>
                {!approved && <span className="size-2 shrink-0 rounded-full bg-amber-400 animate-pulse" />}
              </div>

              {/* Shimmering one-way secret token pill */}
              <div className="vault-sheen relative mt-3 flex items-center gap-2 overflow-hidden rounded-xl bg-panel px-3 py-2 font-mono text-[11.5px] text-muted dark:bg-[#1c1c1e]">
                <Icon icon={LockPasswordIcon} size={13} strokeWidth={1.9} className="shrink-0 text-emerald-500" />
                <span className="truncate">{"{{secret:stripe_prod}}"}</span>
                <span className="ml-auto shrink-0 text-[10.5px] text-subtle">{zh ? "已屏蔽" : "masked"}</span>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2">
                {approved ? (
                  <>
                    <span className="stamp-pop inline-flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-500">
                      <Icon icon={CheckmarkCircle02Icon} size={15} strokeWidth={2} />
                      <span>{zh ? "已放行 · 200 OK" : "Approved · 200 OK"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setApproved(false)}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-control px-3 text-[11.5px] font-medium text-muted transition-colors hover:bg-control-hover hover:text-fg"
                    >
                      <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                      <span>{zh ? "重置" : "Reset"}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <span className="font-mono text-[11px] text-subtle">rm -rf · {zh ? "硬拦截" : "blocked"}</span>
                    <button
                      type="button"
                      onClick={() => setApproved(true)}
                      data-press
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-fg px-4 text-[12.5px] font-medium text-bg transition-colors hover:bg-fg/88"
                    >
                      <Icon icon={Tick02Icon} size={13.5} strokeWidth={2.2} />
                      <span>{zh ? "批准" : "Approve"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 3 (6 cols, #devices): Multi-Computer Fleet Topology         */}
        {/* ================================================================ */}
        <article data-bento-card id="devices" className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-6">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "跨所有电脑协同工作" : "Works across all your computers"}
            </h3>
            <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "把本地 Mac、Windows、Linux 连成统一机队，也能在几秒内启动专属云电脑。"
                : "Pair your own Mac, Windows and Linux machines with a code, or launch a cloud computer in seconds."}
            </p>
          </div>

          <div className="relative mt-7 flex min-h-[216px] items-center justify-between gap-2">
            {/* Connecting curved topology SVG behind nodes */}
            <svg
              viewBox="0 0 520 200"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              fill="none"
              aria-hidden="true"
            >
              {/* Left 3 local machines -> Center Hub */}
              <path d="M135 38 C205 38, 210 100, 260 100" stroke="var(--line)" strokeWidth="1.25" />
              <path d="M135 100 L260 100" stroke="var(--line)" strokeWidth="1.25" />
              <path d="M135 162 C205 162, 210 100, 260 100" stroke="var(--line)" strokeWidth="1.25" />
              {/* Center Hub -> Right Cloud Computer */}
              <path d="M260 100 L380 100" stroke="var(--line)" strokeWidth="1.25" />

              {/* Animated light pulses along fleet bus */}
              <path
                d="M135 38 C205 38, 210 100, 260 100"
                stroke="#a78bfa"
                strokeWidth="1.6"
                strokeLinecap="round"
                className="signal-pulse"
              />
              <path
                d="M135 162 C205 162, 210 100, 260 100"
                stroke="#34d399"
                strokeWidth="1.6"
                strokeLinecap="round"
                className="signal-pulse"
                style={{ animationDelay: "1.1s" }}
              />
              <path
                d="M260 100 L380 100"
                stroke="#a78bfa"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="signal-pulse"
                style={{ animationDelay: "0.6s" }}
              />
            </svg>

            {/* Left column: Local fleet pills */}
            <div className="relative z-10 flex w-[42%] max-w-[175px] flex-col gap-3">
              {[
                { os: "mac" as const, name: "MacBook Pro" },
                { os: "windows" as const, name: zh ? "主力工作站" : "Workstation" },
                { os: "linux" as const, name: zh ? "家用服务器" : "Home server" },
              ].map((m) => (
                <div
                  key={m.name}
                  className="flex items-center gap-2 rounded-2xl bg-bg/95 px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]"
                >
                  <OSIcon os={m.os} size={13.5} className="shrink-0 text-muted" />
                  <span className="truncate text-[12px] font-medium text-fg">{m.name}</span>
                  <span className="ml-auto size-1.5 shrink-0 rounded-full bg-emerald-400" />
                </div>
              ))}
            </div>

            {/* Center: Minimal Acestes fleet relay node */}
            <div className="relative z-10 grid size-12 shrink-0 place-items-center rounded-2xl bg-bg shadow-[inset_0_0_0_1px_rgba(167,139,250,0.35),0_10px_28px_-8px_rgba(124,58,237,0.45)] dark:bg-[#161322]">
              <span
                aria-hidden="true"
                className="inline-block mask-brand text-fg"
                style={{
                  maskImage: "url(/brand/mark.png)",
                  WebkitMaskImage: "url(/brand/mark.png)",
                  height: 20,
                  aspectRatio: "352 / 406",
                }}
              />
            </div>

            {/* Right: Instant Cloud Computer node */}
            <div className="soft-float relative z-10 flex w-[40%] max-w-[175px] flex-col rounded-2xl bg-bg/95 p-3 shadow-[inset_0_0_0_1px_var(--line),0_14px_32px_-12px_rgba(0,0,0,0.45)] dark:bg-[#131315]">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-gradient-to-br from-[#1d1830] via-[#13131b] to-[#0d1414] p-2">
                <div className="flex gap-1">
                  <span className="size-1 rounded-full bg-white/35" />
                  <span className="size-1 rounded-full bg-white/20" />
                  <span className="size-1 rounded-full bg-white/20" />
                </div>
                <div className="mt-2 space-y-1.5">
                  <span className="block h-1 w-3/4 rounded-full bg-white/30" />
                  <span className="block h-1 w-1/2 rounded-full bg-[#a78bfa]/65" />
                  <span className="block h-1 w-5/6 rounded-full bg-emerald-400/55" />
                </div>
                <span aria-hidden="true" className="mini-cursor-1 pointer-events-none absolute top-0 left-0">
                  <svg width="9" height="12" viewBox="0 0 11 14">
                    <path d="M1 1l8.5 7.2H5.3L3 12.6z" fill="#fff" stroke="#111" strokeWidth="1" strokeLinejoin="round" />
                  </svg>
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <Icon icon={CloudIcon} size={13} strokeWidth={1.9} className="shrink-0 text-muted" />
                <span className="truncate text-[12px] font-medium text-fg">{zh ? "云电脑" : "Cloud"}</span>
                <span className="live-dot ml-auto size-1.5 shrink-0 rounded-full bg-emerald-400" />
              </div>
              <p className="mt-0.5 text-[11px] text-subtle">{zh ? "6 秒就绪 · 24/7" : "Ready in 6s · 24/7"}</p>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 4 (6 cols): 180+ Connectors — Converging Hub-and-Spoke      */}
        {/* ================================================================ */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-6">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "180+ 连接器与任意 MCP 服务" : "Works in 180+ apps and any MCP server"}
            </h3>
            <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "一键授权连接 Gmail、Slack、Notion、Linear、GitHub、Stripe，或接入任意本地与远程 MCP。"
                : "One-click sign-in for Gmail, Slack, Notion, Linear, GitHub and Stripe, plus any local or remote MCP server."}
            </p>
          </div>

          <div className="relative mt-6 flex flex-col justify-between">
            <div className="relative flex min-h-[192px] items-center justify-between px-1 sm:px-3">
              {/* Converging hairline SVG traces + animated light packets */}
              <svg
                viewBox="0 0 520 192"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                fill="none"
                aria-hidden="true"
              >
                {/* Left 4 traces */}
                <path d="M56 24 C150 24, 175 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M56 72 C150 72, 185 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M56 120 C150 120, 185 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M56 168 C150 168, 175 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                {/* Right 4 traces */}
                <path d="M464 24 C370 24, 345 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M464 72 C370 72, 335 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M464 120 C370 120, 335 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />
                <path d="M464 168 C370 168, 345 96, 260 96" stroke="var(--line)" strokeWidth="1.2" />

                {/* Traveling signal pulses */}
                <path d="M56 24 C150 24, 175 96, 260 96" stroke="#a78bfa" strokeWidth="1.6" strokeLinecap="round" className="signal-pulse" />
                <path d="M56 120 C150 120, 185 96, 260 96" stroke="#a78bfa" strokeWidth="1.6" strokeLinecap="round" className="signal-pulse" style={{ animationDelay: "1.3s" }} />
                <path d="M464 72 C370 72, 335 96, 260 96" stroke="#a78bfa" strokeWidth="1.6" strokeLinecap="round" className="signal-pulse" style={{ animationDelay: "0.7s" }} />
                <path d="M464 168 C370 168, 345 96, 260 96" stroke="#34d399" strokeWidth="1.6" strokeLinecap="round" className="signal-pulse" style={{ animationDelay: "2.1s" }} />
              </svg>

              {/* Left 4 icon nodes */}
              <div className="relative z-10 flex flex-col gap-2.5">
                {LEFT_CONNECTORS.map((c) => (
                  <span
                    key={c.slug}
                    title={c.label}
                    className="grid size-10 place-items-center rounded-2xl bg-bg shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]"
                  >
                    <MiniAppLogo slug={c.slug} size={17} />
                  </span>
                ))}
              </div>

              {/* Central Acestes Hub */}
              <div className="relative z-10 flex flex-col items-center">
                <div className="grid size-16 place-items-center rounded-[22px] bg-bg shadow-[inset_0_0_0_1px_rgba(167,139,250,0.38),0_0_40px_-8px_rgba(124,58,237,0.45)] dark:bg-[#161322]">
                  <span
                    aria-hidden="true"
                    className="inline-block mask-brand text-fg"
                    style={{
                      maskImage: "url(/brand/mark.png)",
                      WebkitMaskImage: "url(/brand/mark.png)",
                      height: 26,
                      aspectRatio: "352 / 406",
                    }}
                  />
                </div>
                <span className="mt-2 rounded-full bg-bg/90 px-2.5 py-0.5 font-mono text-[10.5px] text-muted shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]">
                  MCP + OAuth
                </span>
              </div>

              {/* Right 4 icon nodes */}
              <div className="relative z-10 flex flex-col gap-2.5">
                {RIGHT_CONNECTORS.map((c) => (
                  <span
                    key={c.slug}
                    title={c.label}
                    className="grid size-10 place-items-center rounded-2xl bg-bg shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]"
                  >
                    <MiniAppLogo slug={c.slug} size={17} />
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-[12.5px]">
              <span className="text-subtle">{zh ? "支持自定义本地与远程 MCP" : "Includes custom local & remote MCP"}</span>
              <a href="/connectors" className="font-medium text-fg transition-opacity hover:opacity-75">
                {zh ? "浏览全部 180+ →" : "Browse all 180+ →"}
              </a>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 5 (7 cols, #channels): Channel Convergence + Mini Reply     */}
        {/* ================================================================ */}
        <article data-bento-card id="channels" className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "走到哪都能直接派活" : "Message it from anywhere"}
            </h3>
            <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "在 Telegram、Discord、Slack 或 Matrix 里给机器人发消息，它查清问题并回报结果。"
                : "Send work from Telegram, Discord, Slack or Matrix. Your bot investigates, confirms, and reports back."}
            </p>
          </div>

          <div className="relative mt-7 flex flex-col items-center">
            {/* Top row of 4 floating real-color channel pills */}
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
              {(["telegram", "discord", "slack", "matrix"] as const).map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 rounded-full bg-bg/95 px-3.5 py-1.5 text-[12px] font-medium text-fg capitalize shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]"
                >
                  <ChannelMark name={name} tone="color" size={14} className="text-fg" />
                  <span>{name}</span>
                </span>
              ))}
            </div>

            {/* Subtle converging traces into chat */}
            <svg viewBox="0 0 360 36" className="pointer-events-none h-8 w-full max-w-[340px]" fill="none" aria-hidden="true">
              <path d="M54 0 C54 22, 180 14, 180 36" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M138 0 C138 18, 180 18, 180 36" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M222 0 C222 18, 180 18, 180 36" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M306 0 C306 22, 180 14, 180 36" stroke="var(--line)" strokeWidth="1.2" />
              <path d="M54 0 C54 22, 180 14, 180 36" stroke="#a78bfa" strokeWidth="1.5" strokeLinecap="round" className="signal-pulse" />
              <path d="M306 0 C306 22, 180 14, 180 36" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" className="signal-pulse" style={{ animationDelay: "1.5s" }} />
            </svg>

            {/* Clean floating minimal 2-bubble exchange */}
            <div className="w-full max-w-[520px] space-y-2.5 rounded-[22px] bg-bg/85 p-4 shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]">
              <div className="flex justify-end">
                <span className="max-w-[82%] rounded-2xl rounded-br-md bg-fg px-3.5 py-2 text-[12.5px] font-medium text-bg">
                  {zh ? "商城网站是不是挂了？客户说打不开" : "Is the shop website down? A customer says it won't load."}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={24} />
                <div className="max-w-[86%] rounded-2xl rounded-bl-md bg-panel px-3.5 py-2 text-[12.5px] leading-relaxed text-fg dark:bg-[#1c1c1e]">
                  <span>
                    {zh
                      ? "昨晚发布后内存占满。已重启 nginx 并验证 200 OK（1.2 秒恢复）。"
                      : "Memory filled after last night's deploy. Restarted nginx and verified 200 OK in 1.2s."}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 6 (5 cols): Schedules 24/7 — Abstract Orbital Clock Sweep   */}
        {/* ================================================================ */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-5">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "按你的时间表 7×24 运行" : "Schedules that run 24/7"}
            </h3>
            <p className="mt-2 max-w-[40ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "设好一次例行任务，无论电脑是否开机，醒来直接查看完成的结果。"
                : "Set a routine once and wake up to finished work, even when your laptop is closed."}
            </p>
          </div>

          <div className="relative mt-5 flex flex-col items-center">
            {/* Minimal abstract 24h orbital dial with sweeping beam */}
            <div className="relative grid size-[136px] place-items-center">
              <svg viewBox="0 0 140 140" className="size-full overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="acestes-sweep" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0" />
                    <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.65" />
                  </linearGradient>
                </defs>
                {/* Concentric matte rings */}
                <circle cx="70" cy="70" r="58" fill="none" stroke="var(--line)" strokeWidth="1" />
                <circle cx="70" cy="70" r="40" fill="none" stroke="var(--line)" strokeWidth="1" strokeDasharray="2 5" />
                <circle cx="70" cy="70" r="22" fill="none" stroke="var(--line)" strokeWidth="1" />

                {/* Rotating sweep hand */}
                <g className="orbit-sweep">
                  <path d="M70 70 L70 12 A58 58 0 0 1 118 38 Z" fill="url(#acestes-sweep)" opacity="0.22" />
                  <line x1="70" y1="70" x2="70" y2="12" stroke="#a78bfa" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="70" cy="12" r="3" fill="#c4b5fd" />
                </g>

                {/* Scheduled job nodes on outer ring */}
                <circle cx="114" cy="34" r="3.5" fill={activeSchedule === 0 ? "#34d399" : "var(--subtle)"} />
                <circle cx="122" cy="96" r="3.5" fill={activeSchedule === 1 ? "#a78bfa" : "var(--subtle)"} />
                <circle cx="24" cy="104" r="3.5" fill={activeSchedule === 2 ? "#34d399" : "var(--subtle)"} />
              </svg>
              <span className="absolute font-mono text-[11px] font-medium text-fg tabular-nums">24/7</span>
            </div>

            {/* Compact synced schedule ticker pills */}
            <div className="mt-3 w-full space-y-1.5">
              {schedules.map((s, idx) => {
                const active = idx === activeSchedule;
                return (
                  <div
                    key={s.name}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] transition-colors duration-300 ${
                      active
                        ? "bg-bg/95 text-fg shadow-[inset_0_0_0_1px_var(--line)] dark:bg-[#131315]"
                        : "text-muted"
                    }`}
                  >
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${
                        active ? "live-dot bg-emerald-400" : "bg-subtle/60"
                      }`}
                    />
                    <span className="font-mono text-[11px] text-subtle tabular-nums">{s.time}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                    <span className="hidden shrink-0 text-[11px] text-subtle sm:inline">{s.meta}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </article>
      </div>
    </Section>
  );
}
