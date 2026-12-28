"use client";

import { useRef, useState } from "react";
import {
  Calendar03Icon,
  Cancel01Icon,
  Clock01Icon,
  CloudIcon,
  File01Icon,
  Folder01Icon,
  RefreshIcon,
  Search01Icon,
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
 * "What Acestes does": 6-card alternating asymmetric bento grid (7/5, 5/7, 7/5)
 * built directly from Acestes Desktop & Acestes Cloud's real borderless matte
 * components: UsagePanel, ApprovalRequest, AgentChannelsSection,
 * CloudSandboxWorkspace + DevicesSection, McpLibrary, and JobsPanel.
 */

type UsageAccount = {
  brand: BrandName;
  tint: string;
  provider: string;
  account: string;
  shortPct: number;
  shortReset: string;
  weekPct: number;
  weekReset: string;
  tone?: "ok" | "warn";
};

const USAGE_ACCOUNTS: UsageAccount[] = [
  {
    brand: "claude",
    tint: "text-[#d97757]",
    provider: "Claude Code",
    account: "brad@tryacestes.com",
    shortPct: 24,
    shortReset: "3h 12m",
    weekPct: 48,
    weekReset: "Thu 14:00",
  },
  {
    brand: "openai",
    tint: "text-fg",
    provider: "Codex",
    account: "Machine login",
    shortPct: 16,
    shortReset: "4h 05m",
    weekPct: 31,
    weekReset: "Mon 09:00",
  },
  {
    brand: "gemini",
    tint: "text-[#5b8cff] dark:text-[#7aa7ff]",
    provider: "Antigravity",
    account: "brad@tryacestes.com",
    shortPct: 11,
    shortReset: "4h 40m",
    weekPct: 22,
    weekReset: "Sun 20:00",
  },
  {
    brand: "grok",
    tint: "text-fg",
    provider: "SuperGrok",
    account: "API + Plan",
    shortPct: 78,
    shortReset: "1h 18m",
    weekPct: 64,
    weekReset: "Fri 18:00",
    tone: "warn",
  },
];

type ConnectorItem = {
  id: "gmail" | "slack" | "notion" | "linear" | "github" | "stripe" | "supabase" | "cloudflare" | "postgres";
  name: string;
  category: string;
  categoryZh: string;
};

const CONNECTORS: ConnectorItem[] = [
  { id: "gmail", name: "Gmail", category: "Communication", categoryZh: "通讯" },
  { id: "slack", name: "Slack", category: "Communication", categoryZh: "通讯" },
  { id: "notion", name: "Notion", category: "Productivity", categoryZh: "效率" },
  { id: "linear", name: "Linear", category: "Developer", categoryZh: "开发" },
  { id: "github", name: "GitHub", category: "Developer", categoryZh: "开发" },
  { id: "stripe", name: "Stripe", category: "Finance", categoryZh: "财务" },
  { id: "supabase", name: "Supabase", category: "Database", categoryZh: "数据库" },
  { id: "cloudflare", name: "Cloudflare", category: "Infra", categoryZh: "基础设施" },
  { id: "postgres", name: "PostgreSQL", category: "Database", categoryZh: "数据库" },
];

function ConnectorLogo({ id, size = 18 }: { id: ConnectorItem["id"]; size?: number }) {
  if (id === "gmail") {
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
  if (id === "slack") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
        <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
        <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
        <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
      </svg>
    );
  }
  const map: Record<string, { d: string; fill?: string }> = {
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
    supabase: {
      d: "M13.7 21.8c-.6.8-1.9.4-1.9-.6V14h8.6c1 0 1.6 1.2 1 2l-7.7 5.8ZM10.3 2.2c.6-.8 1.9-.4 1.9.6V10H3.6c-1 0-1.6-1.2-1-2l7.7-5.8Z",
      fill: "#3ECF8E",
    },
    cloudflare: {
      d: "M16.5 17.5H6.1a3.6 3.6 0 0 1-.4-7.18A5.4 5.4 0 0 1 16.1 8.9a4.3 4.3 0 0 1 .4 8.6Zm2.7-1.1h2.1a1.7 1.7 0 0 0 .2-3.38 2.6 2.6 0 0 0-2.5-2.02c-.2 0-.4.02-.6.07a5.1 5.1 0 0 1 .8 5.33Z",
      fill: "#F38020",
    },
    postgres: {
      d: "M12 3C7.03 3 3 4.79 3 7v10c0 2.21 4.03 4 9 4s9-1.79 9-4V7c0-2.21-4.03-4-9-4Zm0 2c3.87 0 7 1.12 7 2s-3.13 2-7 2-7-1.12-7-2 3.13-2 7-2Zm0 14c-3.87 0-7-1.12-7-2v-2.1c1.73.98 4.24 1.6 7 1.6s5.27-.62 7-1.6V17c0 .88-3.13 2-7 2Zm0-4.5c-3.87 0-7-1.12-7-2v-2.1c1.73.98 4.24 1.6 7 1.6s5.27-.62 7-1.6v2.1c0 .88-3.13 2-7 2Z",
      fill: "#336791",
    },
  };
  const entry = map[id];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={entry?.fill || "currentColor"} className={entry?.fill ? undefined : "text-fg"} aria-hidden="true">
      <path d={entry?.d} />
    </svg>
  );
}

/** Exact Acestes Settings Toggle switch (settings/ui/Toggle.jsx). */
function MiniToggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-fg" : "bg-black/15 dark:bg-white/15"
      }`}
    >
      <span
        className={`inline-block size-[14px] rounded-full transition-transform duration-200 ${
          checked ? "translate-x-[19px] bg-bg" : "translate-x-[3px] bg-white dark:bg-neutral-300"
        }`}
      />
    </button>
  );
}

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const root = useRef<HTMLDivElement>(null);

  // Real interactive state for each curated Acestes UI preview
  const [approvalState, setApprovalState] = useState<"waiting" | "approved" | "declined">("waiting");
  const [computerTab, setComputerTab] = useState<"desktop" | "files" | "fleet">("desktop");
  const [addedConnectors, setAddedConnectors] = useState<string[]>(["gmail", "slack", "github", "supabase"]);
  const [connectorQuery, setConnectorQuery] = useState("");
  const [enabledChannels, setEnabledChannels] = useState<Record<string, boolean>>({
    telegram: true,
    slack: true,
    discord: true,
    matrix: false,
  });
  const [enabledJobs, setEnabledJobs] = useState<Record<string, boolean>>({
    morning: true,
    certs: true,
    backup: true,
  });

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return;
      const cards = gsap.utils.toArray<HTMLElement>("[data-bento-card]", root.current);
      if (cards.length) {
        gsap.fromTo(
          cards,
          { y: 18, opacity: 0.01 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            ease: "expo.out",
            stagger: 0.07,
            clearProps: "transform,opacity",
            scrollTrigger: { trigger: root.current, start: "top 85%", once: true },
          },
        );
      }
    },
    { scope: root },
  );

  const toggleConnector = (id: string) => {
    setAddedConnectors((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const channels = [
    {
      id: "telegram" as const,
      name: "Telegram",
      desc: zh ? "手机与桌面端即时 Webhook 对话" : "Instant webhook delivery on phone & desktop",
    },
    {
      id: "slack" as const,
      name: "Slack",
      desc: zh ? "一键配置频道 @提及与私信回复" : "1-click App Manifest for DMs & mentions",
    },
    {
      id: "discord" as const,
      name: "Discord",
      desc: zh ? "斜杠命令 /ask 与私信自动配对" : "Slash commands (/ask, /status) in DMs & servers",
    },
    {
      id: "matrix" as const,
      name: "Matrix",
      desc: zh ? "支持 Element 与自托管 Homeserver" : "Works with Element or self-hosted Synapse",
    },
  ];

  const fleetDevices = [
    { os: "mac" as const, name: "MacBook Pro", reach: "Tailscale · 12 ms", items: "214 synced", online: true },
    { os: "windows" as const, name: "Workstation PC", reach: zh ? "局域网 · 2 ms" : "Same network · 2 ms", items: "214 synced", online: true },
    { os: "linux" as const, name: zh ? "云电脑 (2 核 · 4 GB)" : "Cloud computer (2c · 4 GB)", reach: "cloud.tryacestes.com", items: zh ? "24/7 在线" : "Online 24/7", online: true },
  ];

  const jobs = [
    {
      id: "morning",
      name: zh ? "每日早报" : "Morning briefing",
      schedule: zh ? "每天 08:00 · 下次 明天 08:00" : "Every day at 08:00 · Next Tomorrow 08:00",
      bot: { name: "Chief", shape: "halo" as const, from: "#D97706", to: "#FBBF24" },
      model: "Opus 5.6",
      dots: ["ok", "ok", "ok", "ok", "ok"],
    },
    {
      id: "certs",
      name: zh ? "TLS 证书与磁盘巡检" : "Cert & disk watch",
      schedule: zh ? "每 6 小时 · 上次正常 2 小时前" : "Every 6 hours · Last ok 2h ago",
      bot: { name: "Palinurus", shape: "hex" as const, from: "#0284C7", to: "#38BDF8" },
      model: "GPT 6.3",
      dots: ["ok", "ok", "ok", "ok", "ok"],
    },
    {
      id: "backup",
      name: zh ? "夜间数据库恢复演练" : "Nightly DB restore check",
      schedule: zh ? "每天 02:30 · 14 GB 校验通过" : "Every day at 02:30 · Verified 14 GB",
      bot: { name: "Backups", shape: "pebble" as const, from: "#7C3AED", to: "#C084FC" },
      model: "Gemini Neon",
      dots: ["ok", "ok", "warn", "ok", "ok"],
    },
  ];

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

      {/* Alternating asymmetric bento grid (7/5, 5/7, 7/5) built from real curated Acestes UI */}
      <div ref={root} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ================================================================ */}
        {/* Card 1 (7 cols) — Real UsagePanel.jsx (Connected AI accounts)    */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-6">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "自带你已有的 AI 订阅与配额面板" : "Bring your own AI plans, all in one place"}
            </h3>
            <p className="mt-1.5 max-w-[50ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "把 Claude Code、Codex、Antigravity、Grok 和本地模型放在同一张实时配额表里，桌面端零加价。"
                : "Track 5-hour and weekly usage across Claude Code, Codex, Antigravity, Grok and local models side by side, with zero markup on desktop."}
            </p>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="rounded-[20px] bg-[#f4f5f7] p-4 dark:bg-[#131315] sm:p-5">
              {/* Real UsagePanel.jsx column header */}
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-4 border-b border-black/[0.06] pb-2.5 text-[11px] font-medium text-muted dark:border-white/[0.07] sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem] sm:gap-x-6">
                <span>{zh ? "账号" : "Account"}</span>
                <span>{zh ? "5 小时" : "5-hour"}</span>
                <span>{zh ? "本周" : "Weekly"}</span>
              </div>

              {/* Real UsagePanel.jsx AccountRow rows */}
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {USAGE_ACCOUNTS.map((row) => {
                  const warn = row.tone === "warn";
                  return (
                    <div
                      key={row.provider}
                      className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-4 py-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem] sm:gap-x-6"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white dark:bg-[#1c1c1e]">
                          <BrandIcon name={row.brand} size={14} className={row.tint} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-fg">{row.provider}</p>
                          <p className="truncate text-[11px] text-subtle">{row.account}</p>
                        </div>
                      </div>

                      {/* 5-hour WindowCell */}
                      <div className="min-w-0">
                        <div className="flex items-baseline justify-between gap-1.5">
                          <span
                            className={`text-[12.5px] font-semibold tabular-nums ${
                              warn ? "text-amber-600 dark:text-amber-400" : "text-fg"
                            }`}
                          >
                            {row.shortPct}%
                          </span>
                          <span className="hidden truncate text-[10px] text-subtle tabular-nums sm:inline">
                            {row.shortReset}
                          </span>
                        </div>
                        <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full ${
                              warn ? "bg-amber-500" : "bg-gray-800/80 dark:bg-white/75"
                            }`}
                            style={{ width: `${row.shortPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Weekly WindowCell */}
                      <div className="min-w-0">
                        <div className="flex items-baseline justify-between gap-1.5">
                          <span className="text-[12.5px] font-semibold text-fg tabular-nums">{row.weekPct}%</span>
                          <span className="hidden truncate text-[10px] text-subtle tabular-nums sm:inline">
                            {row.weekReset}
                          </span>
                        </div>
                        <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-gray-800/80 dark:bg-white/75"
                            style={{ width: `${row.weekPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 2 (5 cols) — Real ApprovalRequest.jsx (Exact approval card) */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-6">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "敏感操作先确认，密钥永不明文" : "Approval cards before changes run"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "执行敏感命令前会完整展示原文和目标主机，密钥以单向占位符屏蔽，模型永远看不到明文。"
                : "Sensitive calls pause above the composer with the exact command and target host. Secrets stay masked as one-way references."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="space-y-2.5 rounded-[20px] bg-[#f4f5f7] p-4 dark:bg-[#131315]">
              {/* Real settled ApprovalRequest row from the previous read-only step */}
              <div className="flex h-9 items-center gap-2 rounded-lg bg-white px-3 dark:bg-[#1c1c1e]">
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span className="shrink-0 text-[11.5px] font-medium text-fg">
                  {zh ? "已允许" : "Allowed"}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-subtle">
                  read_file /etc/nginx/sites-enabled/app.conf
                </span>
              </div>

              {approvalState !== "waiting" ? (
                /* Real ApprovalRequest.jsx settled collapsed row */
                <div className="space-y-3">
                  <div className="flex h-9 items-center gap-2 rounded-lg bg-white px-3 dark:bg-white/[0.045]">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${
                        approvalState === "approved" ? "bg-emerald-500" : "bg-neutral-500"
                      }`}
                    />
                    <span className="shrink-0 text-[11.5px] font-medium text-fg">
                      {approvalState === "approved"
                        ? zh ? "已允许" : "Allowed"
                        : zh ? "已拒绝" : "Declined"}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-subtle">
                      systemctl reload nginx && curl -sf https://api.tryacestes.com/health
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1 text-[12px] text-subtle">
                    <span>
                      {approvalState === "approved"
                        ? zh ? "已在 prod-1 执行完成 · 200 OK" : "Executed on prod-1 · 200 OK"
                        : zh ? "已停止，未修改 prod-1" : "Stopped without touching prod-1"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApprovalState("waiting")}
                      className="inline-flex items-center gap-1 font-medium text-fg hover:opacity-75"
                    >
                      <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                      <span>{zh ? "重置" : "Reset"}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Exact ApprovalRequest.jsx CARD + CARD_HEAD + CHOICE rows */
                <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-white shadow-xs dark:border-[#27272a] dark:bg-[#1c1c1e]">
                  <div className="flex h-8 items-center gap-2 border-b border-black/[0.06] px-3 dark:border-[#27272a]">
                    <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span className="text-[11.5px] font-semibold text-fg">
                      {zh ? "运行命令" : "Run command"}
                    </span>
                    <span className="truncate text-[11px] text-subtle">prod-1 · ubuntu</span>
                  </div>

                  <div className="space-y-2 p-2.5">
                    <div className="rounded-lg bg-black/[0.04] px-2.5 py-2 font-mono text-[11px] leading-[1.6] text-fg dark:bg-black/35 dark:text-gray-200">
                      <div>
                        export STRIPE_KEY=<span className="text-emerald-600 dark:text-emerald-400">{"{{secret:stripe_prod}}"}</span>
                      </div>
                      <div>systemctl reload nginx &amp;&amp; curl -sf /health</div>
                    </div>

                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setApprovalState("approved")}
                        className="flex min-h-9 w-full items-center gap-2.5 rounded-lg bg-black/[0.045] px-2.5 py-2 text-left text-[12px] font-medium text-fg transition-colors hover:bg-black/[0.09] dark:bg-[#27272a]/70 dark:hover:bg-[#323236]"
                      >
                        <Icon icon={Tick02Icon} size={14} strokeWidth={2.2} className="shrink-0 text-emerald-500" />
                        <span>{zh ? "允许执行" : "Allow"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setApprovalState("approved")}
                        className="flex min-h-9 w-full items-center gap-2.5 rounded-lg bg-black/[0.045] px-2.5 py-2 text-left text-[12px] font-medium text-fg transition-colors hover:bg-black/[0.09] dark:bg-[#27272a]/70 dark:hover:bg-[#323236]"
                      >
                        <Icon icon={Tick02Icon} size={14} strokeWidth={2.2} className="shrink-0 text-subtle" />
                        <span>{zh ? "本会话内允许" : "Allow for this session"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setApprovalState("declined")}
                        className="flex min-h-9 w-full items-center gap-2.5 rounded-lg bg-black/[0.045] px-2.5 py-2 text-left text-[12px] font-medium text-muted transition-colors hover:bg-black/[0.09] hover:text-fg dark:bg-[#27272a]/70 dark:hover:bg-[#323236]"
                      >
                        <Icon icon={Cancel01Icon} size={14} strokeWidth={2.2} className="shrink-0 text-subtle" />
                        <span>{zh ? "拒绝" : "Decline"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 3 (5 cols, #channels) - Real AgentChannelsSection.tsx       */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="channels"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-4 p-7 pb-5 sm:p-8 sm:pb-6">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
                {zh ? "走到哪都能直接派活" : "Message it from anywhere"}
              </h3>
              <p className="mt-1.5 max-w-[38ch] text-[14.5px] leading-[1.55] text-muted">
                {zh
                  ? "一键接入 Telegram、Slack、Discord、Teams、WhatsApp 与 Matrix，在聊天软件里直接派活。"
                  : "Pair Telegram, Slack, Discord, Teams or WhatsApp in seconds so your bots answer and ask for approval wherever you chat."}
              </p>
            </div>
            <a
              href="/channels"
              className="hidden shrink-0 rounded-full bg-control px-3.5 py-1.5 text-[12.5px] font-medium text-fg transition-colors hover:bg-control-hover sm:inline-flex"
            >
              {zh ? "全部渠道 →" : "All channels →"}
            </a>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="space-y-2 rounded-[20px] bg-[#f4f5f7] p-3 dark:bg-[#131315]">
              <div className="flex items-center justify-between px-1.5 pt-0.5 pb-1 text-[11.5px]">
                <span className="font-medium text-fg">{zh ? "已配置频道" : "Connected channels"}</span>
                <span className="text-subtle tabular-nums">
                  {Object.values(enabledChannels).filter(Boolean).length} {zh ? "个在线" : "active"}
                </span>
              </div>
              {channels.map((ch) => {
                const on = Boolean(enabledChannels[ch.id]);
                return (
                  <div
                    key={ch.id}
                    className="flex items-center gap-3 rounded-[16px] bg-white px-3.5 py-3 transition-colors dark:bg-[#1c1c1e]"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-black/[0.04] dark:bg-[#27272a]/80">
                      <ChannelMark name={ch.id} tone="color" size={18} className="text-fg" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-fg">{ch.name}</span>
                        {on && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            <span>{zh ? "已连接" : "Connected"}</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-muted">{ch.desc}</p>
                    </div>
                    <MiniToggle
                      checked={on}
                      onChange={() => setEnabledChannels((p) => ({ ...p, [ch.id]: !p[ch.id] }))}
                      label={ch.name}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 4 (7 cols, #devices) — Real CloudSandboxWorkspace + Fleet   */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="devices"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-6">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "你的所有电脑，本地与云端一体" : "Your computers, local and in the cloud"}
            </h3>
            <p className="mt-1.5 max-w-[50ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "在聊天旁边直接查看云电脑实时桌面与文件，或把家里和公司的 Mac、Windows、Linux 连成统一机队。"
                : "Watch your bot's live cloud computer and edit its files right beside chat, or pair your own Mac, Windows and Linux fleet."}
            </p>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
            {/* Exact CloudSandboxWorkspace inset borderless matte drawer */}
            <div className="overflow-hidden rounded-[20px] bg-[#f4f5f7] p-3 dark:bg-[#131315]">
              {/* Real segmented pill header: Computer | Files | Fleet */}
              <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                <div className="inline-flex items-center rounded-full bg-black/[0.06] p-0.5 dark:bg-[#1c1c1e]">
                  {(
                    [
                      { id: "desktop", label: zh ? "云电脑" : "Computer" },
                      { id: "files", label: zh ? "文件" : "Files" },
                      { id: "fleet", label: zh ? "设备机队" : "Fleet" },
                    ] as const
                  ).map((t) => {
                    const active = computerTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setComputerTab(t.id)}
                        className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                          active
                            ? "bg-white text-fg shadow-xs dark:bg-[#27272a] dark:text-white"
                            : "text-muted hover:text-fg"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span>{zh ? "实时同步" : "Live stream"}</span>
                </span>
              </div>

              {computerTab === "desktop" && (
                <div className="relative h-[264px] overflow-hidden rounded-[14px] bg-[#1c1c1e] sm:h-[282px]">
                  <img
                    src="/cloud-win11-desktop.jpg"
                    alt="Acestes Cloud live computer workspace"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              {computerTab === "files" && (
                <div className="flex h-[264px] flex-col divide-y divide-black/[0.05] overflow-hidden rounded-[14px] bg-white p-1.5 dark:divide-white/[0.06] dark:bg-[#1c1c1e] sm:h-[282px]">
                  {[
                    { dir: true, name: "src/components", meta: "14 files" },
                    { dir: false, name: "src/App.tsx", meta: "3.4 KB · edited 2m ago" },
                    { dir: false, name: "src/endpoints.ts", meta: "1.1 KB · edited 4m ago" },
                    { dir: false, name: "docker-compose.yml", meta: "1.8 KB · edited 12m ago" },
                    { dir: false, name: "package.json", meta: "612 B" },
                  ].map((f) => (
                    <div key={f.name} className="flex items-center gap-2.5 px-3 py-2.5 text-[12.5px]">
                      <Icon
                        icon={f.dir ? Folder01Icon : File01Icon}
                        size={15}
                        strokeWidth={1.8}
                        className={f.dir ? "shrink-0 text-amber-500" : "shrink-0 text-subtle"}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-fg">{f.name}</span>
                      <span className="shrink-0 text-[11px] text-subtle tabular-nums">{f.meta}</span>
                    </div>
                  ))}
                </div>
              )}

              {computerTab === "fleet" && (
                <div className="flex h-[264px] flex-col justify-between gap-2 sm:h-[282px]">
                  <div className="space-y-2">
                    {fleetDevices.map((d) => (
                      <div
                        key={d.name}
                        className="flex items-center gap-3 rounded-[14px] bg-white px-3.5 py-3 dark:bg-[#1c1c1e]"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-black/[0.04] dark:bg-[#27272a]">
                          {d.name.includes("Cloud") || d.name.includes("云") ? (
                            <Icon icon={CloudIcon} size={15} strokeWidth={1.8} className="text-fg" />
                          ) : (
                            <OSIcon os={d.os} size={14} className="text-fg" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-medium text-fg">{d.name}</span>
                            <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                          </div>
                          <p className="text-[11.5px] text-subtle">{d.reach}</p>
                        </div>
                        <span className="shrink-0 rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-muted dark:bg-white/[0.07]">
                          {d.items}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="px-1 text-[11.5px] text-subtle">
                    {zh
                      ? "所有设备共享同一套配置与记忆，零端口转发。"
                      : "Shared skills, inventory and approvals across every paired computer."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 5 (7 cols) — Real McpLibrary.jsx (PopularCard catalog)      */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="flex items-start justify-between gap-4 p-7 pb-5 sm:p-8 sm:pb-6">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
                {zh ? "180+ 连接器与任意 MCP 服务" : "180+ connectors and any MCP server"}
              </h3>
              <p className="mt-1.5 max-w-[46ch] text-[14.5px] leading-[1.55] text-muted">
                {zh
                  ? "内置常用应用一键连接目录，同时支持直接搜索官方 MCP 注册表或添加本地服务。"
                  : "Browse the built-in catalog for 1-click OAuth apps like Gmail, Slack, Notion and Linear, or add any local or remote MCP server."}
              </p>
            </div>
            <a
              href="/connectors"
              className="hidden shrink-0 rounded-full bg-control px-3.5 py-1.5 text-[12.5px] font-medium text-fg transition-colors hover:bg-control-hover sm:inline-flex"
            >
              {zh ? "浏览全部 →" : "Browse all →"}
            </a>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="rounded-[20px] bg-[#f4f5f7] p-3.5 dark:bg-[#131315] sm:p-4">
              {/* Real McpLibrary.jsx search input bar */}
              <div className="mb-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 dark:bg-[#1c1c1e]">
                <Icon icon={Search01Icon} size={14} strokeWidth={1.8} className="shrink-0 text-subtle" />
                <input
                  type="text"
                  value={connectorQuery}
                  onChange={(e) => setConnectorQuery(e.target.value)}
                  placeholder={zh ? "搜索 180+ 连接器或 MCP 注册表..." : "Search 180+ connectors or MCP registry..."}
                  aria-label={zh ? "搜索连接器" : "Search connectors"}
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg placeholder:text-subtle focus:outline-none"
                />
                <span className="shrink-0 rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums dark:bg-white/[0.06]">
                  {addedConnectors.length} {zh ? "已添加" : "added"}
                </span>
              </div>

              {/* Real McpLibrary.jsx PopularCard 3x3 grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {CONNECTORS.filter((item) => {
                  const q = connectorQuery.trim().toLowerCase();
                  if (!q) return true;
                  return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
                }).map((item) => {
                  const added = addedConnectors.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleConnector(item.id)}
                      className="flex items-center gap-2.5 rounded-[16px] bg-white px-3 py-2.5 text-left transition-colors hover:bg-black/[0.02] dark:bg-[#1c1c1e] dark:hover:bg-[#27272a]/85"
                    >
                      <span className="relative grid size-8 shrink-0 place-items-center rounded-xl bg-black/[0.04] dark:bg-[#27272a]">
                        <ConnectorLogo id={item.id} size={16} />
                        {added && (
                          <span
                            aria-hidden="true"
                            className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#1c1c1e]"
                          >
                            <Icon icon={Tick02Icon} size={9} strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-semibold text-fg">{item.name}</span>
                        <span
                          className={`block truncate text-[11px] ${
                            added ? "font-medium text-emerald-600 dark:text-emerald-400" : "text-subtle"
                          }`}
                        >
                          {added ? (zh ? "已添加" : "Added") : zh ? item.categoryZh : item.category}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 6 (5 cols) — Real JobsPanel.jsx (ScheduleRow + HistoryDots) */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-6">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "按时间表自动运行的定时任务" : "Schedules that run 24/7"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "给任意机器人配置重复例行任务，查看最近 5 次运行记录与模型策略，随时一键启停。"
                : "Give any bot a recurring schedule with per-run history dots, model policy, and one-tap pause."}
            </p>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="space-y-2 rounded-[20px] bg-[#f4f5f7] p-3 dark:bg-[#131315]">
              {jobs.map((job) => {
                const enabled = Boolean(enabledJobs[job.id]);
                return (
                  <div
                    key={job.id}
                    className="flex items-center gap-3 rounded-[18px] bg-white px-3.5 py-3 dark:bg-[#1c1c1e]"
                  >
                    <MiniToggle
                      checked={enabled}
                      onChange={() => setEnabledJobs((p) => ({ ...p, [job.id]: !p[job.id] }))}
                      label={job.name}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Icon
                          icon={job.id === "certs" ? Clock01Icon : Calendar03Icon}
                          size={13}
                          strokeWidth={1.8}
                          className="shrink-0 text-subtle"
                        />
                        <span
                          className={`truncate text-[13px] font-medium ${
                            enabled ? "text-fg" : "text-subtle"
                          }`}
                        >
                          {job.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-subtle">{job.schedule}</p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-black/[0.045] px-1.5 py-0.5 text-[10.5px] font-medium text-muted dark:bg-white/[0.06]">
                          <StillFace shape={job.bot.shape} from={job.bot.from} to={job.bot.to} size={11} />
                          <span>{job.bot.name}</span>
                        </span>
                        <span className="rounded-md bg-black/[0.045] px-1.5 py-0.5 text-[10.5px] font-medium text-muted dark:bg-white/[0.06]">
                          {job.model}
                        </span>
                      </div>
                    </div>
                    {/* Real JobsPanel.jsx 5 HistoryDots */}
                    <span className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                      {job.dots.map((d, i) => (
                        <span
                          key={i}
                          className={`size-2 rounded-full ${
                            !enabled
                              ? "bg-black/15 dark:bg-white/15"
                              : d === "warn"
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                        />
                      ))}
                    </span>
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
