"use client";

import { useRef, useState } from "react";
import {
  Cancel01Icon,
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
 * "What Acestes does": 6-card alternating asymmetric bento grid (7/5, 5/7, 7/5)
 * with minimal, monochrome-first graphics that communicate each capability at a glance.
 */

type PlanMeter = {
  brand: BrandName;
  tint: string;
  name: string;
  pct: number;
  warn?: boolean;
};

const PLAN_METERS: PlanMeter[] = [
  { brand: "claude", tint: "text-[#d97757]", name: "Claude", pct: 24 },
  { brand: "openai", tint: "text-fg", name: "Codex", pct: 16 },
  { brand: "gemini", tint: "text-[#5b8cff] dark:text-[#7aa7ff]", name: "Gemini", pct: 11 },
  { brand: "grok", tint: "text-fg", name: "Grok", pct: 78, warn: true },
];

type ConnectorId =
  | "gmail"
  | "slack"
  | "notion"
  | "linear"
  | "github"
  | "stripe"
  | "supabase"
  | "cloudflare"
  | "postgres";

const CONNECTORS: { id: ConnectorId; name: string }[] = [
  { id: "gmail", name: "Gmail" },
  { id: "slack", name: "Slack" },
  { id: "notion", name: "Notion" },
  { id: "linear", name: "Linear" },
  { id: "github", name: "GitHub" },
  { id: "stripe", name: "Stripe" },
  { id: "supabase", name: "Supabase" },
  { id: "cloudflare", name: "Cloudflare" },
  { id: "postgres", name: "PostgreSQL" },
];

function ConnectorLogo({ id, size = 20 }: { id: ConnectorId; size?: number }) {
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
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={entry?.fill || "currentColor"}
      className={entry?.fill ? undefined : "text-fg"}
      aria-hidden="true"
    >
      <path d={entry?.d} />
    </svg>
  );
}

const CHANNEL_NODES = [
  { id: "telegram" as const, name: "Telegram" },
  { id: "slack" as const, name: "Slack" },
  { id: "discord" as const, name: "Discord" },
  { id: "matrix" as const, name: "Matrix" },
];

const HOUR_TICKS = Array.from({ length: 25 }, (_, i) => i);

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const root = useRef<HTMLDivElement>(null);
  const [approvalState, setApprovalState] = useState<"waiting" | "approved" | "declined">("waiting");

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

  const schedules = [
    { time: "02:30", name: zh ? "数据库恢复校验" : "DB restore check" },
    { time: "08:00", name: zh ? "每日早报" : "Morning briefing" },
    { time: zh ? "每 6h" : "6h", name: zh ? "TLS 证书巡检" : "Cert & disk watch" },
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

      {/* Alternating asymmetric bento grid (7/5, 5/7, 7/5) */}
      <div ref={root} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ================================================================ */}
        {/* Card 1 (7 cols) - Minimal AI plan quota meters                   */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="p-7 pb-4 sm:p-8 sm:pb-5">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "自带你已有的 AI 订阅与配额面板" : "Bring your own AI plans, all in one place"}
            </h3>
            <p className="mt-1.5 max-w-[50ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "把 Claude Code、Codex、Antigravity、Grok 和本地模型放在同一张实时配额表里，桌面端零加价。"
                : "Track 5-hour and weekly usage across Claude Code, Codex, Antigravity, Grok and local models side by side, with zero markup on desktop."}
            </p>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PLAN_METERS.map((plan) => (
                <div
                  key={plan.name}
                  className="flex flex-col justify-between rounded-2xl bg-fg/[0.03] px-4 py-4 ring-1 ring-inset ring-black/[0.05] transition-colors duration-200 hover:bg-fg/[0.055] dark:ring-white/[0.06]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <BrandIcon name={plan.brand} size={18} className={plan.tint} />
                    <span
                      className={`font-mono text-[12px] font-medium tabular-nums ${
                        plan.warn ? "text-amber-600 dark:text-amber-400" : "text-subtle"
                      }`}
                    >
                      {plan.pct}%
                    </span>
                  </div>

                  <div className="mt-8">
                    <span className="block text-[13px] font-medium text-fg">{plan.name}</span>
                    <div className="mt-2 h-[2.5px] overflow-hidden rounded-full bg-fg/[0.08]">
                      <div
                        className={`h-full rounded-full ${
                          plan.warn ? "bg-amber-500" : "bg-fg/75"
                        }`}
                        style={{ width: `${plan.pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 2 (5 cols) - Minimal single-command approval gate           */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="p-7 pb-4 sm:p-8 sm:pb-5">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "敏感操作先确认，密钥永不明文" : "Approval cards before changes run"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "执行敏感命令前会完整展示原文和目标主机，密钥以单向占位符屏蔽，模型永远看不到明文。"
                : "Sensitive calls pause above the composer with the exact command and target host. Secrets stay masked as one-way references."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            <div className="flex min-h-[126px] flex-col justify-between rounded-2xl bg-fg/[0.03] p-4 ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06]">
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="inline-flex items-center gap-2 font-mono text-subtle">
                  <span
                    className={`size-1.5 rounded-full ${
                      approvalState === "waiting"
                        ? "bg-amber-500"
                        : approvalState === "approved"
                          ? "bg-emerald-500"
                          : "bg-subtle"
                    }`}
                  />
                  <span>prod-1</span>
                </span>
                <Icon icon={LockPasswordIcon} size={13} strokeWidth={1.8} className="text-subtle" />
              </div>

              <div className="my-3 truncate rounded-xl bg-fg/[0.04] px-3 py-2 font-mono text-[12px] text-fg">
                <span>deploy --key </span>
                <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400">
                  {"{{secret:stripe}}"}
                </span>
              </div>

              {approvalState === "waiting" ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setApprovalState("approved")}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-fg px-3.5 text-[12.5px] font-medium text-bg transition-opacity hover:opacity-85"
                  >
                    <Icon icon={Tick02Icon} size={13} strokeWidth={2.2} />
                    <span>{zh ? "允许" : "Allow"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalState("declined")}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-fg/[0.06] px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-fg/[0.1] hover:text-fg"
                  >
                    <Icon icon={Cancel01Icon} size={13} strokeWidth={2} />
                    <span>{zh ? "拒绝" : "Decline"}</span>
                  </button>
                </div>
              ) : (
                <div className="flex h-8 items-center justify-between px-1 text-[12.5px]">
                  <span
                    className={
                      approvalState === "approved"
                        ? "font-medium text-emerald-600 dark:text-emerald-400"
                        : "text-subtle"
                    }
                  >
                    {approvalState === "approved"
                      ? zh ? "已放行 · 200 OK" : "Allowed · 200 OK"
                      : zh ? "已拒绝" : "Declined"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setApprovalState("waiting")}
                    aria-label={zh ? "重置示例" : "Reset preview"}
                    className="inline-flex items-center gap-1 text-[12px] text-subtle transition-colors hover:text-fg"
                  >
                    <Icon icon={RefreshIcon} size={12} strokeWidth={2} />
                    <span>{zh ? "重置" : "Reset"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 3 (5 cols, #channels) - Minimal channel convergence hub     */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="channels"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-4 p-7 pb-4 sm:p-8 sm:pb-5">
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

          <div className="flex flex-1 flex-col items-center justify-center px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            <div className="flex w-full max-w-[296px] flex-col items-center">
              {/* 4 channel marks aligned to exact SVG path endpoints */}
              <div className="grid w-full grid-cols-4 place-items-center">
                {CHANNEL_NODES.map((ch) => (
                  <span
                    key={ch.id}
                    title={ch.name}
                    className="grid size-11 place-items-center rounded-2xl bg-fg/[0.035] ring-1 ring-inset ring-black/[0.06] transition-transform duration-200 hover:-translate-y-0.5 dark:ring-white/[0.07]"
                  >
                    <ChannelMark name={ch.id} tone="color" size={18} className="text-fg" />
                  </span>
                ))}
              </div>

              {/* Clean converging hairline vectors */}
              <svg
                viewBox="0 0 296 52"
                className="h-[52px] w-full text-fg"
                fill="none"
                aria-hidden="true"
              >
                {[37, 111, 185, 259].map((x, i) => {
                  const d = `M ${x} 0 C ${x} 28, 148 24, 148 52`;
                  return (
                    <g key={x}>
                      <path d={d} stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.25" />
                      <path
                        d={d}
                        stroke="currentColor"
                        strokeOpacity="0.55"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        className="signal-pulse"
                        style={{ animationDelay: `${i * 0.85}s` }}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Centered Acestes bot hub */}
              <div className="relative grid size-12 place-items-center rounded-2xl bg-fg/[0.05] ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.1]">
                <StillFace shape="squircle" from="#0284C7" to="#38BDF8" size={26} />
                <span
                  aria-hidden="true"
                  className="live-dot absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-panel"
                />
              </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 4 (7 cols, #devices) - Minimal local + cloud topology       */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="devices"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="p-7 pb-4 sm:p-8 sm:pb-5">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "你的所有电脑，本地与云端一体" : "Your computers, local and in the cloud"}
            </h3>
            <p className="mt-1.5 max-w-[50ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "在聊天旁边直接查看云电脑实时桌面与文件，或把家里和公司的 Mac、Windows、Linux 连成统一机队。"
                : "Watch your bot's live cloud computer and edit its files right beside chat, or pair your own Mac, Windows and Linux fleet."}
            </p>
          </div>

          <div className="flex flex-1 items-center px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            <div className="relative w-full">
              {/* Subtle horizontal sync bridge aligned to the vertical center of the 3 screen frames */}
              <svg
                viewBox="0 0 600 10"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-10 top-[46px] h-[10px] w-[calc(100%-5rem)] text-fg"
                fill="none"
                aria-hidden="true"
              >
                <line x1="0" y1="5" x2="600" y2="5" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.25" />
                <line
                  x1="0"
                  y1="5"
                  x2="600"
                  y2="5"
                  stroke="currentColor"
                  strokeOpacity="0.65"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="signal-pulse"
                />
              </svg>

              <div className="relative z-10 grid w-full grid-cols-3 gap-3 sm:gap-4">
              {/* Local Mac */}
              <div className="rounded-2xl bg-panel p-3 ring-1 ring-inset ring-black/[0.06] transition-transform duration-200 hover:-translate-y-0.5 dark:ring-white/[0.08] sm:p-3.5">
                <div className="flex flex-col items-center">
                  <div className="grid h-[64px] w-full place-items-center rounded-xl bg-fg/[0.035] ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06]">
                    <OSIcon os="mac" size={18} className="text-fg/80" />
                  </div>
                  <div aria-hidden="true" className="mt-1 h-[3px] w-10 rounded-full bg-fg/[0.14]" />
                </div>
                <div className="mt-3 flex items-center justify-between gap-1">
                  <span className="truncate text-[12.5px] font-medium text-fg">Mac</span>
                  <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                </div>
              </div>

              {/* Local Windows */}
              <div className="rounded-2xl bg-panel p-3 ring-1 ring-inset ring-black/[0.06] transition-transform duration-200 hover:-translate-y-0.5 dark:ring-white/[0.08] sm:p-3.5">
                <div className="flex flex-col items-center">
                  <div className="grid h-[64px] w-full place-items-center rounded-xl bg-fg/[0.035] ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06]">
                    <OSIcon os="windows" size={16} className="text-fg/80" />
                  </div>
                  <div aria-hidden="true" className="mt-1 h-[3px] w-6 rounded-full bg-fg/[0.14]" />
                </div>
                <div className="mt-3 flex items-center justify-between gap-1">
                  <span className="truncate text-[12.5px] font-medium text-fg">Windows</span>
                  <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                </div>
              </div>

              {/* Always-on Cloud computer */}
              <div className="rounded-2xl bg-panel p-3 ring-1 ring-inset ring-black/[0.08] transition-transform duration-200 hover:-translate-y-0.5 dark:ring-white/[0.12] sm:p-3.5">
                <div className="flex flex-col items-center">
                  <div className="relative grid h-[64px] w-full place-items-center rounded-xl bg-fg/[0.055] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]">
                    <Icon icon={CloudIcon} size={20} strokeWidth={1.7} className="text-fg" />
                    <span
                      aria-hidden="true"
                      className="live-dot absolute top-2.5 right-2.5 size-1.5 rounded-full bg-emerald-500"
                    />
                  </div>
                  <div aria-hidden="true" className="mt-1 h-[3px] w-8 rounded-full bg-emerald-500/35" />
                </div>
                <div className="mt-3 flex items-center justify-between gap-1">
                  <span className="truncate text-[12.5px] font-medium text-fg">
                    {zh ? "云电脑" : "Cloud"}
                  </span>
                  <span className="font-mono text-[10.5px] text-emerald-600 dark:text-emerald-400">
                    24/7
                  </span>
                </div>
              </div>
            </div>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 5 (7 cols) - Minimal 2x5 connector icon field               */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="flex items-start justify-between gap-4 p-7 pb-4 sm:p-8 sm:pb-5">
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

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            <div className="grid grid-cols-5 gap-2.5">
              {CONNECTORS.map((item) => (
                <div
                  key={item.id}
                  title={item.name}
                  aria-label={item.name}
                  className="grid h-[62px] place-items-center rounded-2xl bg-fg/[0.03] ring-1 ring-inset ring-black/[0.05] transition-all duration-200 hover:-translate-y-0.5 hover:bg-fg/[0.06] dark:ring-white/[0.06]"
                >
                  <ConnectorLogo id={item.id} size={20} />
                </div>
              ))}
              <a
                href="/connectors"
                aria-label={zh ? "查看全部 180+ 连接器与 MCP" : "View all 180+ connectors and MCP"}
                className="flex h-[62px] flex-col items-center justify-center rounded-2xl bg-fg/[0.05] font-mono ring-1 ring-inset ring-black/[0.07] transition-all duration-200 hover:-translate-y-0.5 hover:bg-fg/[0.09] dark:ring-white/[0.09]"
              >
                <span className="text-[12px] font-semibold tracking-tight text-fg">MCP</span>
                <span className="text-[10px] text-subtle">+180</span>
              </a>
            </div>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 6 (5 cols) - Minimal 24-hour schedule ruler & rows          */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="p-7 pb-4 sm:p-8 sm:pb-5">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "按时间表自动运行的定时任务" : "Schedules that run 24/7"}
            </h3>
            <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "给任意机器人配置重复例行任务，查看最近运行状态，随时一键启停。"
                : "Give any bot a recurring schedule that runs quietly in the background around the clock."}
            </p>
          </div>

          <div className="flex flex-1 flex-col justify-end px-7 pt-2 pb-7 sm:px-8 sm:pt-3 sm:pb-8">
            {/* Full-width 24-hour hairline tick timeline aligned edge-to-edge with rows */}
            <div className="mb-5 w-full" aria-hidden="true">
              <div className="relative flex h-5 items-end justify-between border-b border-fg/[0.14]">
                {HOUR_TICKS.map((h) => {
                  const major = h % 6 === 0;
                  return (
                    <span
                      key={h}
                      className={`w-px ${major ? "h-2.5 bg-fg/35" : "h-1.5 bg-fg/[0.14]"}`}
                    />
                  );
                })}
                {/* Scheduled run markers at 02:30, 08:00, and 18:00 */}
                <span
                  style={{ left: `${(2.5 / 24) * 100}%` }}
                  className="absolute bottom-0 size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-fg/75"
                />
                <span
                  style={{ left: `${(8 / 24) * 100}%` }}
                  className="live-dot absolute bottom-0 size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-emerald-500"
                />
                <span
                  style={{ left: `${(18 / 24) * 100}%` }}
                  className="absolute bottom-0 size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-fg/75"
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-subtle/75 tabular-nums">
                <span>00</span>
                <span>06</span>
                <span>12</span>
                <span>18</span>
                <span>24</span>
              </div>
            </div>

            {/* 3 ultra-clean hairline schedule rows */}
            <div className="divide-y divide-line">
              {schedules.map((job) => (
                <div key={job.name} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-11 shrink-0 font-mono text-[11.5px] text-subtle tabular-nums">
                      {job.time}
                    </span>
                    <span className="truncate text-[13px] font-medium text-fg">{job.name}</span>
                  </div>
                  <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                </div>
              ))}
            </div>
          </div>
        </article>
      </div>
    </Section>
  );
}
