"use client";

import { useEffect, useRef, useState } from "react";
import type { ShapeId } from "@/lib/face/renderer";
import type { SiteLocale } from "@/lib/i18n";
import { Section } from "../frame";
import { StillFace } from "../still-face";
import { ButtonLink } from "../ui";

type AppSlug = "gmail" | "googlecalendar" | "notion" | "hubspot" | "slack" | "stripe" | "linear" | "github";

const SINGLE_MARKS: Record<"github" | "hubspot" | "linear" | "notion" | "stripe", { p: string; c?: string }> = {
  github: {
    p: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  },
  hubspot: {
    p: "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z",
    c: "#FF7A59",
  },
  linear: {
    p: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
    c: "#5E6AD2",
  },
  notion: {
    p: "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
  },
  stripe: {
    p: "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
    c: "#635BFF",
  },
};

function AppMark({ slug, size = 16 }: { slug: AppSlug; size?: number }) {
  if (slug === "slack") {
    return (
      <svg role="img" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
        <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
        <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
        <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
        <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
      </svg>
    );
  }
  if (slug === "googlecalendar") {
    return (
      <svg role="img" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
        <rect x="5.5" y="5.5" width="13" height="13" fill="#FFFFFF" />
        <path fill="#4285F4" d="M18 6V1.5A1.5 1.5 0 0 0 16.5 0h-15A1.5 1.5 0 0 0 0 1.5v16.5h6V6h12z" />
        <path fill="#1967D2" d="M18 0h4.5A1.5 1.5 0 0 1 24 1.5V6h-6V0z" />
        <path fill="#FBBC04" d="M18 6h6v12h-6V6z" />
        <path fill="#34A853" d="M6 18h12v6H6v-6z" />
        <path fill="#188038" d="M0 18h6v6H1.5A1.5 1.5 0 0 1 0 22.5V18z" />
        <path fill="#EA4335" d="M18 18h6l-6 6v-6z" />
        <path fill="#4285F4" d="M10.4 15.6c-.9 0-1.65-.45-2.05-1.15l1.05-.45c.22.42.58.65 1 .65.58 0 1.02-.35 1.02-.88 0-.55-.45-.88-1.1-.88h-.57v-.98h.52c.56 0 .96-.3.96-.8 0-.48-.36-.78-.88-.78-.45 0-.77.25-.92.62l-1-.42c.28-.72 1-1.2 1.92-1.2 1.15 0 1.98.7 1.98 1.72 0 .62-.34 1.1-.84 1.36.64.26 1.04.8 1.04 1.52 0 1.05-.9 1.67-2.13 1.67zm4.93-.12h-1.16v-5.3l-1.35.95-.58-.86 2.2-1.57h.89v6.78z" />
      </svg>
    );
  }
  if (slug === "gmail") {
    return (
      <svg role="img" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
        <path fill="#4285F4" d="M1.64 20.5h3.82v-9.27L0 7.14v11.72c0 .9.73 1.64 1.64 1.64z" />
        <path fill="#34A853" d="M18.55 20.5h3.82c.9 0 1.64-.73 1.64-1.64V7.14l-5.45 4.09v9.27z" />
        <path fill="#FBBC04" d="M18.55 4.14v7.09L24 7.14V4.95c0-2.02-2.31-3.18-3.93-1.96l-1.52 1.15z" />
        <path fill="#EA4335" d="M5.45 11.23V4.14L12 9.05l6.55-4.91v7.09L12 16.14l-6.55-4.91z" />
        <path fill="#C5221F" d="M0 4.95v2.19l5.45 4.09V4.14L3.93 2.99C2.31 1.78 0 2.93 0 4.95z" />
      </svg>
    );
  }
  const entry = SINGLE_MARKS[slug];
  return (
    <svg role="img" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={entry.c || "currentColor"} className={entry.c ? undefined : "text-fg"}>
      <path d={entry.p} />
    </svg>
  );
}

type RoutineItem = {
  id: string;
  time: string;
  name: string;
  schedule: string;
  paused?: boolean;
  bot: { name: string; shape: ShapeId; from: string; to: string };
  apps: AppSlug[];
  ranAt: string;
  headline: string;
  rows: { app: AppSlug; label: string; detail: string }[];
  deliveredTo: string;
};

const ROUTINES: RoutineItem[] = [
  {
    id: "morning",
    time: "08:00",
    name: "Morning briefing",
    schedule: "Every day at 8:00 AM",
    bot: { name: "Chief of Staff", shape: "halo", from: "#D97706", to: "#FBBF24" },
    apps: ["gmail", "googlecalendar", "notion"],
    ranAt: "Today, 8:00 AM",
    headline: "3 meetings today, 2 priority replies drafted, Q4 notes synced.",
    rows: [
      { app: "googlecalendar", label: "Calendar", detail: "Design review at 10:30, Brightside Health call at 14:00." },
      { app: "gmail", label: "Inbox", detail: "Drafted replies to Sarah and Mark; archived 34 newsletters." },
      { app: "notion", label: "Notion", detail: "Added pre-call notes and open action items to Today." },
    ],
    deliveredTo: "Sent to Telegram and Acestes",
  },
  {
    id: "leads",
    time: "08:15",
    name: "Inbox & leads",
    schedule: "Every 15 minutes",
    bot: { name: "Sales Desk", shape: "squircle", from: "#7C3AED", to: "#C084FC" },
    apps: ["gmail", "hubspot", "slack"],
    ranAt: "Today, 8:15 AM",
    headline: "Qualified inbound from Brightside Health and prepared a tailored reply.",
    rows: [
      { app: "gmail", label: "Gmail", detail: "Flagged enterprise pilot request from Dana Kim (VP Ops)." },
      { app: "hubspot", label: "HubSpot", detail: "Created deal, enriched company size (180 seats) and logged thread." },
      { app: "slack", label: "Slack", detail: "Posted summary in #leads with draft reply ready to send." },
    ],
    deliveredTo: "Waiting in Gmail drafts",
  },
  {
    id: "metrics",
    time: "09:00",
    name: "Revenue & releases",
    schedule: "Weekdays at 9:00 AM",
    bot: { name: "Product Ops", shape: "triangle", from: "#059669", to: "#34D399" },
    apps: ["stripe", "linear", "github"],
    ranAt: "Today, 9:00 AM",
    headline: "$4,280 in new subscriptions (+18% WoW), 4 PRs merged overnight.",
    rows: [
      { app: "stripe", label: "Stripe", detail: "12 new Pro upgrades, 1 Max upgrade, zero failed renewals." },
      { app: "github", label: "GitHub", detail: "4 PRs merged to main; release notes drafted for next tag." },
      { app: "linear", label: "Linear", detail: "Closed 6 shipped issues and moved 2 blockers to top of cycle." },
    ],
    deliveredTo: "Posted to #daily-pulse",
  },
  {
    id: "research",
    time: "Mon",
    name: "Competitor watch",
    schedule: "Mondays at 8:00 AM",
    paused: true,
    bot: { name: "Research Desk", shape: "orb", from: "#E11D48", to: "#FB7185" },
    apps: ["notion", "github", "slack"],
    ranAt: "Mon, 8:00 AM",
    headline: "Tracked pricing and changelog updates across 8 competing tools.",
    rows: [
      { app: "notion", label: "Notion", detail: "Updated comparison matrix with two tier price increases." },
      { app: "github", label: "GitHub", detail: "Summarized 3 new open-source releases and feature diffs." },
      { app: "slack", label: "Slack", detail: "Shared 5-bullet takeaway with links to primary sources." },
    ],
    deliveredTo: "Paused until next Monday",
  },
];

const ROUTINES_ZH: RoutineItem[] = [
  {
    id: "morning",
    time: "08:00",
    name: "每日早报",
    schedule: "每天早上 8:00",
    bot: { name: "幕僚长", shape: "halo", from: "#D97706", to: "#FBBF24" },
    apps: ["gmail", "googlecalendar", "notion"],
    ranAt: "今天 08:00",
    headline: "今天有 3 场会议、2 封重点回复已起草，Q4 纪要已同步。",
    rows: [
      { app: "googlecalendar", label: "日历", detail: "10:30 设计评审，14:00 Brightside Health 沟通。" },
      { app: "gmail", label: "收件箱", detail: "已起草给 Sarah 和 Mark 的回复，归档 34 封订阅邮件。" },
      { app: "notion", label: "Notion", detail: "已把会前纪要和待办事项写入“今日计划”。" },
    ],
    deliveredTo: "已发送至 Telegram 和 Acestes",
  },
  {
    id: "leads",
    time: "08:15",
    name: "收件箱与商机",
    schedule: "每 15 分钟",
    bot: { name: "销售台", shape: "squircle", from: "#7C3AED", to: "#C084FC" },
    apps: ["gmail", "hubspot", "slack"],
    ranAt: "今天 08:15",
    headline: "已筛选 Brightside Health 询盘，并准备好定制回复草稿。",
    rows: [
      { app: "gmail", label: "Gmail", detail: "标记来自 Dana Kim（运营副总裁）的企业试用咨询。" },
      { app: "hubspot", label: "HubSpot", detail: "创建商机、补全企业规模（180 席位）并记录邮件往来。" },
      { app: "slack", label: "Slack", detail: "在 #leads 频道发出摘要，回复草稿随时可发。" },
    ],
    deliveredTo: "已保存至 Gmail 草稿箱",
  },
  {
    id: "metrics",
    time: "09:00",
    name: "营收与发布",
    schedule: "工作日 9:00",
    bot: { name: "产品运营", shape: "triangle", from: "#059669", to: "#34D399" },
    apps: ["stripe", "linear", "github"],
    ranAt: "今天 09:00",
    headline: "新增订阅 $4,280（周环比 +18%），昨夜合并 4 个 PR。",
    rows: [
      { app: "stripe", label: "Stripe", detail: "新增 12 位 Pro 升级、1 位 Max 升级，零续费失败。" },
      { app: "github", label: "GitHub", detail: "4 个 PR 已合入 main，已起草下个版本的更新说明。" },
      { app: "linear", label: "Linear", detail: "关闭 6 个已上线问题，将 2 个阻塞项置顶到当前周期。" },
    ],
    deliveredTo: "已发布至 #daily-pulse",
  },
  {
    id: "research",
    time: "周一",
    name: "竞品动态监测",
    schedule: "每周一 8:00",
    paused: true,
    bot: { name: "研究台", shape: "orb", from: "#E11D48", to: "#FB7185" },
    apps: ["notion", "github", "slack"],
    ranAt: "周一 08:00",
    headline: "持续跟踪 8 款竞品的定价变动与更新日志。",
    rows: [
      { app: "notion", label: "Notion", detail: "更新了对比矩阵，记录两款产品的套餐涨价。" },
      { app: "github", label: "GitHub", detail: "汇总了 3 个开源新版本发布与功能差异。" },
      { app: "slack", label: "Slack", detail: "分享了 5 条核心结论并附上原始来源链接。" },
    ],
    deliveredTo: "已暂停至下周一",
  },
];

const HIGHLIGHTS = [
  {
    title: "180+ connectors",
    line: "Gmail, Slack, Notion, Linear, GitHub, Stripe, Calendar and any MCP server.",
  },
  {
    title: "Runs even offline",
    line: "Keep bots running 24/7 in Acestes Cloud, or run them locally on your own machine.",
  },
  {
    title: "Your rules, your models",
    line: "Run hands-free or confirm key steps first, with any frontier or local model.",
  },
];

const HIGHLIGHTS_ZH = [
  {
    title: "180+ 连接器",
    line: "原生接入 Gmail、Slack、Notion、Linear、GitHub、Stripe、日历及任意 MCP 服务。",
  },
  {
    title: "关机也不停工",
    line: "在 Acestes Cloud 上 7×24 持续运行，或在你自己的电脑上本地执行。",
  },
  {
    title: "你的规则，你的模型",
    line: "可全自动放手执行，也可在关键步骤先由你确认，支持主流前沿模型与本地模型。",
  },
];

const STEP_MS = 4400;

export function Security({ locale = "en" }: { locale?: SiteLocale }) {
  const isZh = locale === "zh";
  const routines = isZh ? ROUTINES_ZH : ROUTINES;
  const highlights = isZh ? HIGHLIGHTS_ZH : HIGHLIGHTS;

  const [activeIndex, setActiveIndex] = useState(0);
  const [pausedLoop, setPausedLoop] = useState(false);
  const [inView, setInView] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setInView(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || pausedLoop) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % routines.length);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [inView, pausedLoop, routines.length]);

  const current = routines[activeIndex] ?? routines[0];

  return (
    <Section id="security" label={isZh ? "定时例行任务" : "Routines"}>
      {/* Editorial left-aligned opener, matching Roles above */}
      <div className="flex flex-col justify-between gap-6 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:px-12">
        <div className="max-w-[960px]">
          <h2 className="font-display text-[32px] leading-[1.06] font-medium tracking-[-0.03em] sm:text-[42px]">
            <span className="block text-fg">{isZh ? "按你的时间表自动开工。" : "Works on your schedule."}</span>
            <span className="block text-muted">
              {isZh ? "设好一次例行任务，醒来直接看结果。" : "Set a routine once. Wake up to finished work."}
            </span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href="/connectors" variant="outline" size="md" arrow>
            {isZh ? "浏览连接器" : "Browse connectors"}
          </ButtonLink>
        </div>
      </div>

      {/* Minimal 2-column split: vertical day timeline on left, clean run output on right */}
      <div
        ref={panelRef}
        onMouseEnter={() => setPausedLoop(true)}
        onMouseLeave={() => setPausedLoop(false)}
        className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:divide-x lg:divide-line"
      >
        {/* Left: Minimal vertical timeline */}
        <div className="flex flex-col border-b border-line px-5 py-6 sm:px-10 sm:py-8 lg:border-b-0 lg:px-12">
          {routines.map((item, idx) => {
            const active = idx === activeIndex;
            const passed = idx < activeIndex;
            const isFirst = idx === 0;
            const isLast = idx === routines.length - 1;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPausedLoop(true);
                }}
                aria-pressed={active}
                className="group relative flex flex-1 items-stretch text-left outline-none"
              >
                {/* Timestamp column */}
                <span
                  className={`w-12 shrink-0 self-center font-mono text-[12px] tabular-nums transition-colors ${
                    active ? "text-fg" : "text-subtle group-hover:text-muted"
                  }`}
                >
                  {item.time}
                </span>

                {/* Continuous vertical timeline rail + precision node */}
                <span className="relative mx-3 flex w-4 shrink-0 flex-col items-center sm:mx-4" aria-hidden="true">
                  {/* Upper rail segment */}
                  <span
                    className={`w-px flex-1 transition-colors duration-300 ${
                      isFirst ? "bg-transparent" : passed || active ? "bg-fg/45" : "bg-line"
                    }`}
                  />
                  {/* Node */}
                  <span
                    className={`relative z-10 shrink-0 rounded-full transition-all duration-300 ${
                      active
                        ? "size-2 bg-fg ring-4 ring-fg/12"
                        : item.paused
                          ? "size-[7px] border border-subtle/70 bg-bg group-hover:border-fg/60"
                          : passed
                            ? "size-[6px] bg-fg/55"
                            : "size-[6px] bg-subtle/45 group-hover:bg-fg/60"
                    }`}
                  />
                  {/* Lower rail segment */}
                  <span
                    className={`w-px flex-1 transition-colors duration-300 ${
                      isLast ? "bg-transparent" : passed ? "bg-fg/45" : "bg-line"
                    }`}
                  />
                </span>

                {/* Routine content */}
                <span
                  className={`my-1.5 flex min-w-0 flex-1 items-center justify-between gap-4 rounded-xl px-3.5 py-3.5 transition-colors ${
                    active ? "bg-panel/80" : "group-hover:bg-panel/35"
                  }`}
                >
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-[15px] font-medium tracking-[-0.01em] transition-colors ${
                        active ? "text-fg" : "text-fg/70 group-hover:text-fg"
                      }`}
                    >
                      {item.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted">
                      {item.paused ? (isZh ? "已暂停" : "Paused") : item.schedule}
                    </span>
                  </span>

                  <span
                    className={`flex shrink-0 items-center gap-2 transition-opacity ${
                      active ? "opacity-95" : "opacity-55 group-hover:opacity-85"
                    }`}
                  >
                    {item.apps.map((slug) => (
                      <span key={slug} className="inline-flex size-5 items-center justify-center">
                        <AppMark slug={slug} size={15} />
                      </span>
                    ))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Clean output preview for selected routine */}
        <div className="flex flex-col justify-between bg-panel/25 px-5 py-8 sm:px-10 sm:py-10 lg:px-12">
          <div key={current.id} className="animate-[fadeIn_240ms_ease-out]">
            {/* Bot + status meta */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <StillFace
                  shape={current.bot.shape}
                  from={current.bot.from}
                  to={current.bot.to}
                  size={30}
                />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-fg">{current.bot.name}</p>
                  <p className="text-[12.5px] text-subtle">{current.ranAt}</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                <span
                  className={`size-1.5 rounded-full ${
                    current.paused ? "bg-subtle" : "bg-emerald-500"
                  }`}
                />
                <span>{current.paused ? (isZh ? "已暂停" : "Paused") : isZh ? "已完成" : "Completed"}</span>
              </span>
            </div>

            {/* Plain-language headline summary */}
            <p className="mt-7 max-w-[48ch] text-[19px] leading-[1.4] font-medium tracking-[-0.015em] text-fg sm:text-[21px]">
              {current.headline}
            </p>

            {/* Scannable app rows with real brand marks */}
            <ul className="mt-7 divide-y divide-line border-t border-line">
              {current.rows.map((row) => (
                <li key={row.label} className="flex items-start gap-3.5 py-4">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center">
                    <AppMark slug={row.app} size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[14px] font-medium text-fg">{row.label}</span>
                    <p className="mt-0.5 text-[14px] leading-relaxed text-muted">{row.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Subtle delivery footer */}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4 text-[12.5px] text-subtle">
            <span>{current.deliveredTo}</span>
            <span className="tabular-nums">{current.schedule}</span>
          </div>
        </div>
      </div>

      {/* Quiet 3-column typographic strip (no boxed icons) */}
      <div className="grid divide-y divide-line border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {highlights.map((item) => (
          <div key={item.title} className="px-5 py-7 sm:px-8 sm:py-8 lg:px-10">
            <h3 className="text-[15.5px] font-medium tracking-[-0.01em] text-fg">{item.title}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{item.line}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}
