"use client";

import { useRef, useState } from "react";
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
 * aligned with agently.dev's tactile editorial grid and Acestes Cloud's
 * monochrome surface ramp.
 */

type PlanRow = {
  brand: BrandName;
  tint: string;
  name: string;
  usage: string;
  pct: number;
};

const PLAN_ROWS: PlanRow[] = [
  { brand: "claude", tint: "text-[#d97757]", name: "Claude Code", usage: "84% 5h · 62% week", pct: 84 },
  { brand: "openai", tint: "text-fg", name: "Codex / ChatGPT", usage: "96% 5h · 79% week", pct: 96 },
  { brand: "gemini", tint: "text-[#5b8cff] dark:text-[#7aa7ff]", name: "Antigravity / Gemini", usage: "92% 5h · 88% week", pct: 92 },
  { brand: "grok", tint: "text-fg", name: "SuperGrok", usage: "68% 5h · 44% week", pct: 68 },
  { brand: "cursor", tint: "text-fg", name: "Cursor & Local Ollama", usage: "Unlimited local", pct: 100 },
];

type ConnectorBadge = {
  name: string;
  slug: "gmail" | "slack" | "notion" | "linear" | "github" | "stripe" | "hubspot" | "calendar";
  bg: string;
};

const CONNECTORS: ConnectorBadge[] = [
  { name: "Gmail", slug: "gmail", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "Slack", slug: "slack", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "Notion", slug: "notion", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "Linear", slug: "linear", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "GitHub", slug: "github", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "Stripe", slug: "stripe", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "HubSpot", slug: "hubspot", bg: "bg-white dark:bg-[#1f1f23]" },
  { name: "Calendar", slug: "calendar", bg: "bg-white dark:bg-[#1f1f23]" },
];

function MiniAppLogo({ slug }: { slug: ConnectorBadge["slug"] }) {
  if (slug === "gmail") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
        <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
        <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
        <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
      </svg>
    );
  }
  if (slug === "calendar") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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
    <svg width="18" height="18" viewBox="0 0 24 24" fill={item?.fill || "currentColor"} className={item?.fill ? undefined : "text-fg"} aria-hidden="true">
      <path d={item?.d} />
    </svg>
  );
}

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [approved, setApproved] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return;
      const cards = gsap.utils.toArray<HTMLElement>("[data-bento-card]", root.current);
      if (cards.length) {
        gsap.fromTo(
          cards,
          { y: 22, opacity: 0.01 },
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
      const bars = gsap.utils.toArray<HTMLElement>("[data-plan-bar]", root.current);
      if (bars.length) {
        gsap.fromTo(
          bars,
          { scaleX: 0, transformOrigin: "left center" },
          {
            scaleX: 1,
            duration: 1.05,
            ease: "expo.out",
            stagger: 0.09,
            delay: 0.2,
            scrollTrigger: { trigger: root.current, start: "top 80%", once: true },
          },
        );
      }
    },
    { scope: root },
  );

  const schedules = zh
    ? [
        { name: "每日早报", when: "每天 08:00", note: "已发往 Telegram，附 3 条待办", status: "done" as const },
        { name: "GitHub CI 故障排查", when: "每 30 分钟", note: "无新增失败", status: "idle" as const },
        { name: "夜间数据库恢复演练", when: "每天 02:30", note: "14 GB 快照 41 秒校验通过", status: "done" as const },
        { name: "TLS 证书到期巡检", when: "每 6 小时", note: "4 台主机全部健康", status: "live" as const },
      ]
    : [
        { name: "Morning briefing", when: "Daily at 8:00 AM", note: "Delivered to Telegram with 3 priorities", status: "done" as const },
        { name: "GitHub failed CI triage", when: "Every 30 minutes", note: "Skipped · nothing new", status: "idle" as const },
        { name: "Nightly DB restore check", when: "Daily at 2:30 AM", note: "14 GB snapshot verified in 41s", status: "done" as const },
        { name: "TLS certificate watch", when: "Every 6 hours", note: "All 4 hosts healthy", status: "live" as const },
      ];

  const machines = zh
    ? [
        { os: "mac" as const, name: "MacBook Pro", task: "整理本周会议纪要", cloud: false },
        { os: "windows" as const, name: "主力工作站", task: "运行本地构建与测试", cloud: false },
        { os: "linux" as const, name: "Linux 云电脑", task: "6 秒启动 · 24/7 在线", cloud: true },
      ]
    : [
        { os: "mac" as const, name: "MacBook Pro", task: "Planning your week", cloud: false },
        { os: "windows" as const, name: "Workstation PC", task: "Running local builds", cloud: false },
        { os: "linux" as const, name: "Cloud computer", task: "Ready in 6s · 24/7 online", cloud: true },
      ];

  return (
    <Section id="features" label={zh ? "Acestes 能做什么" : "What Acestes does"}>
      {/* Editorial header aligned left like agently.dev */}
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

      {/* 6-card asymmetric borderless matte bento grid */}
      <div ref={root} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Card 1 (7 cols): Bring your own subscriptions */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "直接用你已有的 AI 订阅" : "Bring your own AI plans"}
            </h3>
            <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "桌面端零加价，直接连接 Claude Code、Codex、Grok、Gemini、Cursor 或本地 Ollama；云端套餐则直接包含前沿模型额度。"
                : "Desktop bots run on your Claude, ChatGPT, Gemini, Grok or local Ollama setup with zero markup. Or pick Cloud with models included."}
            </p>
          </div>

          <div className="mt-7 rounded-[20px] bg-bg/75 p-4 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]">
            <div className="mb-3 flex items-center justify-between text-[12px] text-subtle">
              <span className="font-medium text-fg/85">{zh ? "你的模型与配额" : "Your connected plans"}</span>
              <span>{zh ? "桌面端 0 抽成" : "No Acestes markup"}</span>
            </div>
            <div className="space-y-2.5">
              {PLAN_ROWS.map((row) => (
                <div
                  key={row.name}
                  className="flex items-center gap-3 rounded-2xl bg-panel/80 px-3.5 py-2.5 dark:bg-[#1c1c1e]"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-control">
                    <BrandIcon name={row.brand} size={14} className={row.tint} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-fg">{row.name}</span>
                  <div className="hidden w-20 overflow-hidden rounded-full bg-control sm:block">
                    <div
                      data-plan-bar
                      className="h-1.5 rounded-full bg-fg/75"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-[12px] text-muted tabular-nums">{row.usage}</span>
                </div>
              ))}
            </div>
          </div>
        </article>

        {/* Card 2 (5 cols): You only step in when it matters (interactive approval + secrets) */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-5">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "只在关键时刻请你拍板" : "You only see what needs you"}
            </h3>
            <p className="mt-2 max-w-[40ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "常规操作自动完成，敏感变更先弹审批卡片；密钥单向加密，模型永远看不到明文。"
                : "Your bots handle routine work, ask before sensitive changes, and never see raw passwords or API keys."}
            </p>
          </div>

          <div className="mt-7 space-y-3">
            {/* Live interactive Approval Card */}
            <div className="rounded-[20px] bg-bg/75 p-4 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]">
              <div className="flex items-center gap-2.5">
                <StillFace shape="hex" from="#0284C7" to="#38BDF8" size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-fg">
                    {zh ? "Palinurus · 请求确认" : "Palinurus · Needs approval"}
                  </p>
                  <p className="truncate text-[12px] text-muted">
                    {zh ? "在 prod-1 上轮换 Stripe Webhook 密钥" : "Rotate Stripe webhook secret on prod-1"}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 flex items-center gap-2 rounded-xl bg-panel px-3 py-2 font-mono text-[12px] text-muted dark:bg-[#1c1c1e]">
                <Icon icon={LockPasswordIcon} size={13} strokeWidth={1.9} className="shrink-0 text-emerald-500" />
                <span className="truncate">STRIPE_SECRET={"{{secret:stripe_prod}}"}</span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                {approved ? (
                  <>
                    <span className="stamp-pop inline-flex items-center gap-1.5 text-[13px] font-medium text-emerald-500">
                      <Icon icon={CheckmarkCircle02Icon} size={15} strokeWidth={2} />
                      <span>{zh ? "已批准 · prod-1 返回 200 OK" : "Approved · prod-1 verified 200 OK"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setApproved(false)}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-control px-3 text-[12px] font-medium text-muted transition-colors hover:bg-control-hover hover:text-fg"
                    >
                      <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                      <span>{zh ? "重置" : "Reset"}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-[12px] text-subtle">
                      {zh ? "点击体验审批交互" : "Click to test approval"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApproved(true)}
                      data-press
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-4 text-[13px] font-medium text-bg transition-colors hover:bg-fg/88"
                    >
                      <Icon icon={Tick02Icon} size={14} strokeWidth={2.2} />
                      <span>{zh ? "批准执行" : "Approve"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-bg/55 px-4 py-2.5 text-[12.5px] text-muted dark:bg-[#131315]/70">
              <span>{zh ? "硬性拦截危险命令" : "Hard-blocked commands"}</span>
              <span className="font-mono text-[11.5px] text-fg/80">rm -rf · blocked</span>
            </div>
          </div>
        </article>

        {/* Card 3 (6 cols): Works across all your computers (#devices anchor) */}
        <article data-bento-card id="devices" className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-6">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "跨所有电脑协同工作" : "Works across all your computers"}
            </h3>
            <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "把家里的 Mac、Windows、Linux 连成一个机队，也能在几秒内启动专属云电脑。"
                : "Connect your own Mac, Windows and Linux machines with a code, or spin up a fresh cloud computer in seconds."}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {machines.map((m, idx) => (
              <div
                key={m.name}
                className="flex flex-col rounded-[18px] bg-bg/75 p-3 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]"
              >
                <div
                  className={`relative aspect-[16/10] overflow-hidden rounded-[11px] ${
                    m.cloud
                      ? "bg-gradient-to-br from-[#182722] via-[#101816] to-[#0a0c0d]"
                      : m.os === "mac"
                        ? "bg-gradient-to-br from-[#27272e] via-[#1c1c21] to-[#121215]"
                        : "bg-gradient-to-br from-[#172231] via-[#111722] to-[#0c0e13]"
                  }`}
                >
                  <div className="absolute inset-[14%] rounded-[6px] bg-white/[0.08] p-2 ring-1 ring-white/10">
                    <div className="flex gap-1">
                      <span className="size-1 rounded-full bg-white/35" />
                      <span className="size-1 rounded-full bg-white/25" />
                      <span className="size-1 rounded-full bg-white/25" />
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <span className="block h-1 w-3/4 rounded-full bg-white/30" />
                      <span className="block h-1 w-1/2 rounded-full bg-white/20" />
                      <span className="block h-1 w-5/6 rounded-full bg-emerald-400/50" />
                    </div>
                  </div>
                  {/* Miniature animated agent cursor */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 left-0 z-10 ${
                      idx === 0 ? "mini-cursor-1" : idx === 1 ? "mini-cursor-2" : "mini-cursor-3"
                    }`}
                  >
                    <svg width="9" height="12" viewBox="0 0 11 14" className="drop-shadow">
                      <path
                        d="M1 1l8.5 7.2H5.3L3 12.6z"
                        fill="#fff"
                        stroke="#111"
                        strokeWidth="1"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {m.cloud ? (
                    <Icon icon={CloudIcon} size={13.5} strokeWidth={1.9} className="shrink-0 text-muted" />
                  ) : (
                    <OSIcon os={m.os} size={13} className="shrink-0 text-muted" />
                  )}
                  <span className="truncate text-[13px] font-medium text-fg">{m.name}</span>
                  <span className="live-dot ml-auto size-1.5 shrink-0 rounded-full bg-emerald-400" />
                </div>
                <p className="mt-0.5 truncate text-[12px] text-muted">{m.task}</p>
              </div>
            ))}
          </div>
        </article>

        {/* Card 4 (6 cols): 180+ connectors and any MCP server */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
                {zh ? "180+ 连接器与任意 MCP 服务" : "Works in 180+ apps and any MCP server"}
              </h3>
              <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-muted">
                {zh
                  ? "一键授权连接 Gmail、Slack、Notion、Linear、GitHub、Stripe 等常用工具，也支持自定义本地或远程 MCP。"
                  : "One-click OAuth for Gmail, Slack, Notion, Linear, GitHub and Stripe, plus any local or remote MCP server you add."}
              </p>
            </div>
          </div>

          <div className="mt-7 rounded-[20px] bg-bg/75 p-4 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]">
            <div className="grid grid-cols-4 gap-2.5">
              {CONNECTORS.map((c, i) => (
                <div
                  key={c.slug}
                  style={{ animationDelay: `${i * 0.6}s` }}
                  className={`connector-tile-pulse flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 shadow-xs ${c.bg}`}
                >
                  <MiniAppLogo slug={c.slug} />
                  <span className="text-[11.5px] font-medium text-muted">{c.name}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-panel/80 px-3.5 py-2 text-[12.5px] dark:bg-[#1c1c1e]">
              <span className="truncate text-muted">
                {zh ? "已为 Dana 起草 Gmail 报价回复，已同步 HubSpot" : "Drafted reply to Dana in Gmail · Logged in HubSpot"}
              </span>
              <a href="/connectors" className="ml-3 shrink-0 font-medium text-fg hover:underline">
                {zh ? "浏览全部 →" : "Browse all →"}
              </a>
            </div>
          </div>
        </article>

        {/* Card 5 (7 cols): Message it from anywhere (#channels anchor) */}
        <article data-bento-card id="channels" className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "走到哪都能直接派活" : "Message it from anywhere"}
            </h3>
            <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "在 Telegram、Discord、Slack 或 Matrix 里直接给你的机器人发消息，它查完问题后发回一键确认按钮。"
                : "Send work from Telegram, Discord, Slack or Matrix. Your bot investigates, asks for your go-ahead, and reports back."}
            </p>
          </div>

          <div className="mt-7 rounded-[20px] bg-bg/75 p-4 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]">
            <div className="space-y-2.5">
              <div className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl rounded-br-md bg-fg px-3.5 py-2 text-[13px] text-bg">
                  {zh ? "商城网站是不是挂了？客户说打不开" : "Is the shop website down? A customer says it won't load."}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={24} />
                <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-panel px-3.5 py-2.5 text-[13px] leading-relaxed text-fg dark:bg-[#1c1c1e]">
                  {zh
                    ? "是的，昨晚更新后服务器内存打满。已按规则重启并验证恢复，当前响应 120ms。"
                    : "Memory filled up after last night's deploy. Restarted nginx and verified 200 OK in 1.2s. I will keep watching it tonight."}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              {(["telegram", "discord", "slack", "matrix"] as const).map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 rounded-full bg-panel px-3 py-1 text-[12px] font-medium text-fg capitalize dark:bg-[#1c1c1e]"
                >
                  <ChannelMark name={name} tone="color" size={14} className="text-fg" />
                  <span>{name}</span>
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* Card 6 (5 cols): Schedules that run 24/7 */}
        <article data-bento-card className="matte-card flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-5">
          <div>
            <h3 className="text-[19px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "按你的时间表 7×24 运行" : "Schedules that run 24/7"}
            </h3>
            <p className="mt-2 max-w-[40ch] text-[14.5px] leading-relaxed text-muted">
              {zh
                ? "设定一次例行任务，无论电脑是否开机，醒来直接查看完成的结果。"
                : "Set a routine once and wake up to finished work, even when your laptop is closed."}
            </p>
          </div>

          <div className="mt-7 space-y-2 rounded-[20px] bg-bg/75 p-3.5 shadow-[inset_0_1px_0_var(--line)] dark:bg-[#131315]">
            {schedules.map((s) => (
              <div
                key={s.name}
                className="flex items-start gap-3 rounded-2xl bg-panel/85 px-3.5 py-2.5 dark:bg-[#1c1c1e]"
              >
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${
                    s.status === "done"
                      ? "bg-emerald-500"
                      : s.status === "live"
                        ? "live-dot bg-emerald-400"
                        : "bg-subtle/60"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-fg">{s.name}</span>
                    <span className="shrink-0 text-[11.5px] text-subtle">{s.when}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-muted">{s.note}</p>
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </Section>
  );
}
