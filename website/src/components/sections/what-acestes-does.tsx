"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  CheckmarkCircle02Icon,
  LockPasswordIcon,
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
 * with balanced checkerboard visual rhythm (soft Acestes purple desktop UI frames
 * alternating with deep matte #131315 product panels), flush bottom edges, crisp
 * typography, and quiet interactive micro-animations.
 */

type PlanRow = {
  brand: BrandName;
  tint: string;
  ring: string;
  name: string;
  model: string;
  usage: string;
  usageTone?: string;
  pct: number;
};

const PLAN_ROWS: PlanRow[] = [
  { brand: "claude", tint: "text-[#d97757]", ring: "#34d399", name: "Claude Max", model: "Opus 5.6", usage: "88% 5h · 62% week", pct: 88 },
  { brand: "openai", tint: "text-white", ring: "#34d399", name: "ChatGPT Pro", model: "GPT 6.3 Astra", usage: "96% 5h · 81% week", pct: 96 },
  { brand: "gemini", tint: "text-[#7aa7ff]", ring: "#34d399", name: "Google AI Ultra", model: "Gemini Neon", usage: "100% 5h · 93% week", pct: 100 },
  { brand: "grok", tint: "text-white", ring: "#a1a1aa", name: "SuperGrok", model: "Grok 4.6", usage: "54% 5h · 37% week", pct: 54 },
  { brand: "cursor", tint: "text-white", ring: "#fb923c", name: "Cursor Pro", model: "Local + Cloud", usage: "12% 5h · 28% week", usageTone: "text-[#fb923c]", pct: 12 },
];

const DOT_SERIES = [
  { label: "Mon", dots: 3, hi: true },
  { label: "Tue", dots: 5, hi: false },
  { label: "Wed", dots: 4, hi: false },
  { label: "Thu", dots: 6, hi: false },
  { label: "Fri", dots: 3, hi: false },
  { label: "Sat", dots: 2, hi: false },
  { label: "Sun", dots: 5, hi: false },
  { label: "Today", dots: 4, hi: true },
];

function PlanRing({ pct, color }: { pct: number; color: string }) {
  const r = 10.5;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="13" cy="13" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.75" />
      <circle
        cx="13"
        cy="13"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c}`}
      />
    </svg>
  );
}

function SlackMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
      <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
      <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
      <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function GmailMark({ size = 14 }: { size?: number }) {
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

function HubSpotMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
      <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" />
    </svg>
  );
}

function NotionMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
      <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
    </svg>
  );
}

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [activePlan, setActivePlan] = useState(0);
  const [approved, setApproved] = useState(false);
  const [activeFleetRow, setActiveFleetRow] = useState(3);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    const t = window.setInterval(() => {
      setActivePlan((prev) => (prev + 1) % PLAN_ROWS.length);
    }, 3400);
    return () => window.clearInterval(t);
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
            stagger: 0.07,
            clearProps: "transform,opacity",
            scrollTrigger: { trigger: root.current, start: "top 85%", once: true },
          },
        );
      }
    },
    { scope: root },
  );

  const currentPlan = PLAN_ROWS[activePlan] ?? PLAN_ROWS[0];

  const fleetRows = zh
    ? [
        { os: "mac" as const, host: "MacBook Pro", spec: "本地 · Apple Silicon", status: "在线" },
        { os: "windows" as const, host: "Workstation PC", spec: "本地 · Windows 11", status: "构建中" },
        { os: "linux" as const, host: "prod-1.internal", spec: "SSH · Ubuntu 24.04", status: "18 ms" },
        { os: "linux" as const, host: "Cloud computer", spec: "云电脑 · 24/7 在线", status: "6 秒就绪" },
      ]
    : [
        { os: "mac" as const, host: "MacBook Pro", spec: "Local · Apple Silicon", status: "Online" },
        { os: "windows" as const, host: "Workstation PC", spec: "Local · Windows 11", status: "Building" },
        { os: "linux" as const, host: "prod-1.internal", spec: "SSH · Ubuntu 24.04", status: "18 ms" },
        { os: "linux" as const, host: "Cloud computer", spec: "Persistent · 24/7", status: "Ready in 6s" },
      ];

  const routines = zh
    ? [
        {
          shape: "halo" as const,
          from: "#D97706",
          to: "#FBBF24",
          title: "每日早报与日程同步",
          when: "每天 08:00",
          status: "已完成",
          sub: "已起草 3 封重点回复并发送至 Telegram。",
        },
        {
          shape: "hex" as const,
          from: "#0284C7",
          to: "#38BDF8",
          title: "巡检线上证书与磁盘",
          when: "每 6 小时",
          status: "已跳过",
          statusSub: "全部健康",
        },
        {
          shape: "pebble" as const,
          from: "#7C3AED",
          to: "#C084FC",
          title: "夜间数据库恢复演练",
          when: "每天 02:30",
          status: "已校验",
          statusSub: "14 GB · 41s",
        },
      ]
    : [
        {
          shape: "halo" as const,
          from: "#D97706",
          to: "#FBBF24",
          title: "Morning briefing",
          when: "Daily at 8:00 AM",
          status: "Delivered",
          sub: "Drafted 3 priority replies and synced Today.",
        },
        {
          shape: "hex" as const,
          from: "#0284C7",
          to: "#38BDF8",
          title: "Watch certs & disk space",
          when: "Every 6 hours",
          status: "Skipped",
          statusSub: "all healthy",
        },
        {
          shape: "pebble" as const,
          from: "#7C3AED",
          to: "#C084FC",
          title: "Nightly DB restore check",
          when: "Daily at 2:30 AM",
          status: "Verified",
          statusSub: "14 GB · 41s",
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
            : "Personal AI bots on your desktop or in the cloud, on your own AI plans."}
        </p>
      </div>

      {/* Alternating asymmetric bento grid: 7/5, 5/7, 7/5 */}
      <div ref={root} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ================================================================ */}
        {/* Card 1 (7 cols) — Wallpaper UI: Live charts & real output        */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7 lg:h-[520px]"
        >
          <div className="p-7 pb-6 sm:p-8 sm:pb-6">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
              {zh ? "实时图表与真实结果" : "Live charts and real output"}
            </h3>
            <p className="mt-1.5 max-w-[48ch] text-[15px] leading-[1.55] text-muted">
              {zh
                ? "直接向你的机器人提问，答案会以实时图表、日志摘要或可执行草稿呈现，并附带真实来源。"
                : "Ask Acestes about your servers, deploys or revenue and get live charts, real metrics and ready drafts with sources."}
            </p>
          </div>

          <div className="px-5 sm:px-7">
            <div className="bento-wallpaper relative overflow-hidden rounded-t-[20px] px-4 pt-5 pb-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] sm:px-7 sm:pt-6">
              {/* Top pill status banner */}
              <div className="mx-auto mb-4 flex w-fit items-center gap-3 rounded-full bg-[#131315]/85 px-4 py-1.5 text-[12px] text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                <span>{zh ? "4 台生产主机全部健康" : "All 4 production hosts healthy."}</span>
                <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-medium text-white">
                  {zh ? "实时" : "Live"}
                </span>
              </div>

              {/* Crisp dark Acestes metric card */}
              <div className="mx-auto max-w-[520px] rounded-[20px] bg-[#161619]/95 p-5 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75),inset_0_0_0_1px_rgba(255,255,255,0.09)] backdrop-blur-xl">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={26} />
                    <div>
                      <p className="text-[13.5px] font-medium text-white">
                        {zh ? "本周线上部署与可用率" : "Deploys and uptime this week"}
                      </p>
                      <p className="text-[11.5px] text-neutral-400">
                        {zh ? "tryacestes.com · 4 台主机" : "tryacestes.com · 4 hosts"}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-400">
                    <Icon icon={Tick02Icon} size={13} strokeWidth={2.2} />
                    <span>{zh ? "已验证" : "Verified"}</span>
                  </span>
                </div>

                {/* 3 headline numbers */}
                <div className="mt-5 grid grid-cols-3 gap-4">
                  <div>
                    <p className="font-display text-[26px] leading-none font-medium tracking-[-0.03em] text-white tabular-nums">
                      32
                    </p>
                    <p className="mt-1 text-[11.5px] text-neutral-400">{zh ? "次部署" : "deploys"}</p>
                  </div>
                  <div>
                    <p className="font-display text-[26px] leading-none font-medium tracking-[-0.03em] text-white tabular-nums">
                      99.98%
                    </p>
                    <p className="mt-1 text-[11.5px] text-neutral-400">{zh ? "可用率" : "uptime"}</p>
                  </div>
                  <div>
                    <p className="font-display text-[26px] leading-none font-medium tracking-[-0.03em] text-white tabular-nums">
                      18 ms
                    </p>
                    <p className="mt-1 text-[11.5px] text-neutral-400">{zh ? "p95 延迟" : "p95 latency"}</p>
                  </div>
                </div>

                {/* Clean dot-matrix column chart */}
                <div className="mt-5 grid grid-cols-8 items-end gap-2 pt-1">
                  {DOT_SERIES.map((col, idx) => (
                    <div key={col.label} className="flex flex-col items-center gap-1.5">
                      <div className="flex flex-col-reverse items-center gap-[5px]">
                        {Array.from({ length: col.dots }, (_, d) => (
                          <span
                            key={d}
                            className={`size-[7px] rounded-full transition-transform duration-300 ${
                              d === 0 && col.hi
                                ? "bg-emerald-400"
                                : d === col.dots - 1 && idx === DOT_SERIES.length - 1
                                  ? "bg-[#c4b5fd]"
                                  : "bg-white/85"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="mt-1 text-[10px] text-neutral-500">{col.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 2 (5 cols) — Matte Dark UI: Bring your own subscription     */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5 lg:h-[520px]"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-5">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
              {zh ? "自带你已有的 AI 订阅" : "Bring your own subscription"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[15px] leading-[1.55] text-muted">
              {zh
                ? "桌面端直接运行在你已付费的 Claude、ChatGPT、Gemini、Grok 或本地模型上，零加价。"
                : "Desktop bots run on the Claude, ChatGPT, Gemini, Grok or local Ollama plan you already pay for."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-5 sm:px-6">
            <div className="relative overflow-hidden rounded-t-[20px] bg-[#131315] p-4 pb-5 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
              <div className="mb-2.5 flex items-center justify-between px-1.5 text-[11.5px]">
                <span className="font-medium text-neutral-300">{zh ? "你的模型方案" : "Your own plans"}</span>
                <span className="text-neutral-500">{zh ? "桌面端 0 抽成" : "No Acestes markup"}</span>
              </div>

              <div className="space-y-0.5 rounded-[14px] bg-[#1c1c1e] p-1.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                {PLAN_ROWS.map((row, idx) => {
                  const active = idx === activePlan;
                  return (
                    <button
                      key={row.name}
                      type="button"
                      onClick={() => setActivePlan(idx)}
                      className={`flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors duration-200 ${
                        active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"
                      }`}
                    >
                      <span className="relative grid size-[26px] shrink-0 place-items-center">
                        <PlanRing pct={row.pct} color={row.ring} />
                        <BrandIcon name={row.brand} size={12} className={row.tint} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-white">{row.name}</span>
                      <span className={`shrink-0 text-[11.5px] tabular-nums ${row.usageTone ?? "text-neutral-400"}`}>
                        {row.usage}
                      </span>
                      <span className={`w-3.5 shrink-0 text-white transition-opacity ${active ? "opacity-100" : "opacity-0"}`}>
                        <Icon icon={Tick02Icon} size={13} strokeWidth={2.2} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Matching Acestes mini composer bar */}
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[14px] bg-[#1c1c1e] px-3 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                <span className="truncate text-[12.5px] text-neutral-500">
                  {zh ? "发给 Acestes..." : "Ask Acestes"}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#27272a] px-2.5 text-[11.5px] font-medium text-white">
                    <BrandIcon name={currentPlan.brand} size={11.5} className={currentPlan.tint} />
                    <span>{currentPlan.model}</span>
                    <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                  </span>
                  <span className="grid size-7 place-items-center rounded-full bg-[#27272a] text-neutral-300">
                    <Icon icon={ArrowUp01Icon} size={13} strokeWidth={2.2} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 3 (5 cols, #channels) — Matte Dark UI: Message anywhere     */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="channels"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5 lg:h-[520px]"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-5">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
              {zh ? "走到哪都能直接派活" : "Message it from anywhere"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[15px] leading-[1.55] text-muted">
              {zh
                ? "在 Telegram、Discord、Slack 或 Matrix 里像同事一样对话，机器人查清问题并回报。"
                : "Ping your bots from Telegram, Discord, Slack or Matrix, and get answers back right in the thread."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-5 sm:px-6">
            <div className="relative overflow-hidden rounded-t-[20px] bg-[#131315] p-4 pb-6 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
              <div className="space-y-3.5">
                {/* User message */}
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[#27272a] text-[11px] font-semibold text-neutral-200">
                    B
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="font-medium text-neutral-200">
                        Brad <span className="ml-1 font-normal text-neutral-500">9:41</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-neutral-400">
                        <ChannelMark name="telegram" tone="color" size={12} />
                        <span>Telegram</span>
                      </span>
                    </div>
                    <div className="mt-1 w-fit rounded-2xl rounded-tl-md bg-[#27272a] px-3 py-1.5 text-[12.5px] text-neutral-100">
                      <span className="font-medium text-[#c4b5fd]">@Palinurus</span>{" "}
                      {zh ? "商城网站是不是打不开了？" : "is the shop site down?"}
                    </div>
                  </div>
                </div>

                {/* Bot reply */}
                <div className="flex items-start gap-2.5">
                  <StillFace shape="hex" from="#0284C7" to="#38BDF8" size={24} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium text-neutral-200">
                      Palinurus <span className="ml-1 font-normal text-neutral-500">9:41</span>
                    </p>
                    <div className="mt-1 w-fit rounded-2xl rounded-tl-md bg-[#1c1c1e] px-3 py-1.5 text-[12.5px] text-neutral-200 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                      {zh ? "内存占满。已重启 nginx，1.2 秒恢复 200 OK。" : "Memory filled on web-1. Restarted nginx, back to 200 OK in 1.2s."}
                    </div>
                  </div>
                </div>

                {/* Embedded Slack channel card inside the thread */}
                <div className="rounded-[16px] bg-[#1c1c1e] p-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-neutral-200">
                      Maya <span className="ml-1 font-normal text-neutral-500">1:54</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-300">
                      <SlackMark size={12} />
                      <span>#ops</span>
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-neutral-300">
                    <span className="text-[#7aa7ff]">@Acestes</span>{" "}
                    {zh ? "什么时候轮换 prod 证书？" : "when do our prod TLS certs expire?"}
                  </p>
                  <div className="mt-2.5 flex items-start gap-2 border-t border-white/[0.06] pt-2.5">
                    <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-medium text-white">Acestes</span>
                        <span className="rounded bg-white/10 px-1 py-px text-[9.5px] font-medium text-neutral-300">
                          BOT
                        </span>
                        <span className="text-neutral-500">1:54</span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-neutral-300">
                        {zh ? "全部 4 台主机还有 62 天，已安排自动续期。" : "62 days left across all 4 hosts. Auto-renew is scheduled."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#131315] to-transparent"
              />
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 4 (7 cols, #devices) — Wallpaper UI: Across all computers   */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="devices"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7 lg:h-[520px]"
        >
          <div className="p-7 pb-6 sm:p-8 sm:pb-6">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
              {zh ? "跨所有电脑协同工作" : "Works across all your computers"}
            </h3>
            <p className="mt-1.5 max-w-[48ch] text-[15px] leading-[1.55] text-muted">
              {zh
                ? "用配对码把你的 Mac、Windows、Linux 连成统一机队，也能在 6 秒内启动专属云电脑。"
                : "Connect your own Mac, Windows and Linux machines with a code, or spin up a persistent cloud computer in seconds."}
            </p>
          </div>

          <div className="px-5 sm:px-7">
            <div className="bento-wallpaper-2 relative overflow-hidden rounded-t-[20px] px-4 pt-9 pb-7 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] sm:px-7">
              {/* macOS top notch indicator */}
              <div
                aria-hidden="true"
                className="absolute top-0 left-1/2 flex h-7 w-[180px] -translate-x-1/2 items-center justify-between rounded-b-[14px] bg-[#0b0b0d] px-4"
              >
                <span className="size-2 rounded-full bg-emerald-400" />
                <span className="size-2.5 rounded-full border border-white/25 border-t-white/80" />
              </div>

              <div className="relative mx-auto max-w-[540px]">
                {/* Crisp floating macOS fleet table window */}
                <div className="w-[84%] overflow-hidden rounded-[14px] bg-[#161619]/95 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-xl">
                  <div className="flex items-center gap-2 border-b border-white/[0.07] px-3.5 py-2.5">
                    <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                    <span className="size-2.5 rounded-full bg-[#febc2e]" />
                    <span className="size-2.5 rounded-full bg-[#28c840]" />
                    <span className="ml-2 text-[12px] font-medium text-neutral-300">
                      {zh ? "我的电脑机队" : "Fleet · 4 computers"}
                    </span>
                  </div>

                  <div className="divide-y divide-white/[0.06] text-[12px]">
                    <div className="grid grid-cols-[1.2fr_1.1fr_0.7fr] px-3.5 py-2 text-[11px] text-neutral-500">
                      <span>{zh ? "设备" : "Machine"}</span>
                      <span>{zh ? "环境" : "Environment"}</span>
                      <span className="text-right">{zh ? "状态" : "Status"}</span>
                    </div>
                    {fleetRows.map((row, idx) => {
                      const selected = idx === activeFleetRow;
                      return (
                        <button
                          key={row.host}
                          type="button"
                          onClick={() => setActiveFleetRow(idx)}
                          className={`relative grid w-full grid-cols-[1.2fr_1.1fr_0.7fr] items-center px-3.5 py-2.5 text-left transition-colors ${
                            selected ? "bg-white/[0.07] text-white" : "text-neutral-300 hover:bg-white/[0.04]"
                          }`}
                        >
                          {selected && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-[4px] ring-1 ring-[#a78bfa]/75"
                            />
                          )}
                          <span className="flex items-center gap-2 truncate font-medium">
                            <OSIcon os={row.os} size={13} className="shrink-0 text-neutral-400" />
                            <span className="truncate">{row.host}</span>
                          </span>
                          <span className="truncate text-neutral-400">{row.spec}</span>
                          <span className="text-right text-[11.5px] text-emerald-400 tabular-nums">{row.status}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Floating contextual Acestes HUD pill overlapping right side */}
                <div className="soft-float absolute right-0 bottom-5 z-10 flex items-center gap-3 rounded-[16px] bg-[#161619]/96 px-3.5 py-2.5 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85),inset_0_0_0_1px_rgba(255,255,255,0.12)] backdrop-blur-xl">
                  <div>
                    <p className="text-[10px] font-medium tracking-wider text-[#c4b5fd] uppercase">
                      {zh ? "云端接管" : "FLEET"}
                    </p>
                    <p className="text-[12.5px] font-medium text-white">
                      {zh ? "云电脑已就绪" : "Cloud computer live"}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {zh ? "2 核 4 GB · HTTPS 预览" : "2 cores · 4 GB · Live HTTPS"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="grid size-7 place-items-center rounded-lg bg-white/[0.08]">
                      <OSIcon os="mac" size={13} className="text-white" />
                    </span>
                    <span className="grid size-7 place-items-center rounded-lg bg-white/[0.08]">
                      <OSIcon os="windows" size={13} className="text-white" />
                    </span>
                    <span className="grid size-7 place-items-center rounded-lg bg-white/[0.08]">
                      <OSIcon os="linux" size={13} className="text-white" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 5 (7 cols) — Wallpaper UI: 180+ apps + Interactive Approval */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7 lg:h-[520px]"
        >
          <div className="flex items-start justify-between gap-4 p-7 pb-6 sm:p-8 sm:pb-6">
            <div>
              <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
                {zh ? "180+ 连接器，发送前由你确认" : "Works in 180+ apps, asks before it sends"}
              </h3>
              <p className="mt-1.5 max-w-[46ch] text-[15px] leading-[1.55] text-muted">
                {zh
                  ? "原生接入 Gmail、Slack、Notion、Linear、GitHub、Stripe 及任意 MCP，敏感操作先确认且密钥单向加密。"
                  : "Connect Gmail, Slack, Notion, Linear, GitHub, Stripe and any MCP server. Sensitive actions wait for your click."}
              </p>
            </div>
            <a
              href="/connectors"
              className="hidden shrink-0 rounded-full bg-control px-3 py-1.5 text-[12.5px] font-medium text-fg transition-colors hover:bg-control-hover sm:inline-flex"
            >
              {zh ? "全部 180+ →" : "All 180+ →"}
            </a>
          </div>

          <div className="px-5 sm:px-7">
            <div className="bento-wallpaper-3 relative overflow-hidden rounded-t-[20px] px-4 pt-9 pb-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] sm:px-7">
              {/* Top pill status banner */}
              <div className="mx-auto mb-3.5 flex w-fit items-center gap-2.5 rounded-full bg-[#131315]/88 px-3.5 py-1.5 text-[12px] text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md">
                <span className="font-medium text-white">Acestes</span>
                <span className="text-neutral-300">
                  {zh ? "已在 14 个应用中完成，1 项待你确认。" : "Done in 14 apps. One needs you."}
                </span>
                <span className="flex items-center gap-1 pl-1">
                  <GmailMark size={12} />
                  <HubSpotMark size={12} />
                  <NotionMark size={12} />
                </span>
              </div>

              {/* Elevated Interactive Approval Card */}
              <div className="mx-auto max-w-[420px] rounded-[20px] bg-[#161619]/96 p-4 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.82),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-xl">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="relative grid size-8 place-items-center rounded-xl bg-white/[0.08]">
                      <SlackMark size={16} />
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-white">
                        {zh ? "发布到 #releases" : "Post in #releases"}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        {zh ? "Slack · 附带加密密钥校验" : "Slack · ready when you are"}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-amber-300">
                    <span className="size-1.5 rounded-full bg-amber-400" />
                    <span>{approved ? (zh ? "已发送" : "Sent") : zh ? "需你确认" : "Needs you"}</span>
                  </span>
                </div>

                {/* Inner message preview */}
                <div className="mt-3 rounded-[14px] bg-[#1f1f24] p-3 text-[12px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                  <div className="flex items-center justify-between text-[11px] text-neutral-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-300">
                      <SlackMark size={11} />
                      <span>#releases</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-emerald-400">
                      <Icon icon={LockPasswordIcon} size={11} strokeWidth={2} />
                      <span>{"{{secret:webhook}}"}</span>
                    </span>
                  </div>
                  <p className="mt-2 leading-relaxed text-neutral-200">
                    {zh
                      ? "v3.5.4 已部署至生产环境。全部 24 项结账测试通过，p95 稳定在 18 ms。"
                      : "v3.5.4 is live on prod-1. All 24 checkout tests passed, p95 steady at 18 ms."}
                  </p>
                </div>

                {/* Tactile action row */}
                <div className="mt-3.5 flex items-center justify-between">
                  {approved ? (
                    <>
                      <span className="stamp-pop inline-flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-400">
                        <Icon icon={CheckmarkCircle02Icon} size={15} strokeWidth={2} />
                        <span>{zh ? "已发布到 #releases" : "Posted to #releases"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setApproved(false)}
                        className="text-[12px] text-neutral-400 transition-colors hover:text-white"
                      >
                        {zh ? "重置" : "Reset"}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-[12px] text-neutral-400">{zh ? "先等等" : "Not now"}</span>
                      <button
                        type="button"
                        onClick={() => setApproved(true)}
                        data-press
                        className="inline-flex h-8 items-center rounded-full bg-white px-4 text-[12.5px] font-semibold text-black transition-colors hover:bg-neutral-200"
                      >
                        {zh ? "确认发送" : "Approve"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 6 (5 cols) — Matte Dark UI: Routines that run on their own  */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5 lg:h-[520px]"
        >
          <div className="p-7 pb-5 sm:p-8 sm:pb-5">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-fg">
              {zh ? "按时间表自动运行的例行任务" : "Routines that run on their own"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[15px] leading-[1.55] text-muted">
              {zh
                ? "用一句话设好定时任务，无论电脑是否开机，醒来直接查看完成的结果。"
                : "Describe a routine in one sentence. Your bots run it on schedule, even while your laptop is closed."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-5 sm:px-6">
            <div className="relative overflow-hidden rounded-t-[20px] bg-[#131315] p-5 pb-6 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
              <p className="mb-4 text-[13px] font-semibold text-white">
                {zh ? "所有例行任务" : "Everyone's schedules"}
              </p>

              <div className="divide-y divide-white/[0.07]">
                {routines.map((r) => (
                  <div key={r.title} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 shrink-0">
                          <StillFace shape={r.shape} from={r.from} to={r.to} size={24} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-white">{r.title}</p>
                          <p className="mt-0.5 text-[11.5px] text-neutral-400">{r.when}</p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[12px] font-medium text-neutral-200">{r.status}</p>
                        {r.statusSub && <p className="mt-0.5 text-[11px] text-neutral-500">{r.statusSub}</p>}
                      </div>
                    </div>
                    {r.sub && (
                      <p className="mt-2.5 pl-9 text-[12px] leading-relaxed text-neutral-300">{r.sub}</p>
                    )}
                  </div>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#131315] to-transparent"
              />
            </div>
          </div>
        </article>
      </div>
    </Section>
  );
}
