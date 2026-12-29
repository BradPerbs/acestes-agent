"use client";

import { useState } from "react";
import { ArrowRight01Icon, CloudIcon, LockPasswordIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import type { BrandName } from "@/lib/brand-paths";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { ChannelMark } from "../channel-mark";
import { Section } from "../frame";
import { BrandIcon, Icon } from "../icon";
import { OSIcon } from "../os-icons";
import { StillFace } from "../still-face";

/*
 * "What Acestes does": 6-card alternating asymmetric bento grid (7/5, 5/7, 7/5)
 * with borderless monochrome architectural graphics that dissolve into the
 * matte card surface and anchor copy cleanly along a shared bottom baseline.
 */

type PlanRow = {
  brand: BrandName;
  name: string;
  pct: number;
  warn?: boolean;
};

const PLAN_ROWS: PlanRow[] = [
  { brand: "claude", name: "Claude Code", pct: 24 },
  { brand: "openai", name: "Codex", pct: 16 },
  { brand: "gemini", name: "Antigravity", pct: 11 },
  { brand: "grok", name: "SuperGrok", pct: 78, warn: true },
];

const METER_TICKS = Array.from({ length: 28 }, (_, i) => i);

type MonoLogoId =
  | "gmail"
  | "slack"
  | "notion"
  | "linear"
  | "github"
  | "stripe"
  | "supabase"
  | "cloudflare"
  | "postgres"
  | "discord"
  | "telegram"
  | "matrix"
  | "figma"
  | "vercel"
  | "hubspot"
  | "docker";

function MonoConnectorLogo({ id, size = 18 }: { id: MonoLogoId; size?: number }) {
  if (id === "slack" || id === "discord" || id === "telegram" || id === "matrix") {
    return <ChannelMark name={id} tone="mono" size={size} />;
  }
  const paths: Record<string, string> = {
    gmail:
      "M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z",
    notion:
      "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
    linear:
      "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
    github:
      "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
    stripe:
      "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
    supabase:
      "M13.7 21.8c-.6.8-1.9.4-1.9-.6V14h8.6c1 0 1.6 1.2 1 2l-7.7 5.8ZM10.3 2.2c.6-.8 1.9-.4 1.9.6V10H3.6c-1 0-1.6-1.2-1-2l7.7-5.8Z",
    cloudflare:
      "M16.5 17.5H6.1a3.6 3.6 0 0 1-.4-7.18A5.4 5.4 0 0 1 16.1 8.9a4.3 4.3 0 0 1 .4 8.6Zm2.7-1.1h2.1a1.7 1.7 0 0 0 .2-3.38 2.6 2.6 0 0 0-2.5-2.02c-.2 0-.4.02-.6.07a5.1 5.1 0 0 1 .8 5.33Z",
    postgres:
      "M12 3C7.03 3 3 4.79 3 7v10c0 2.21 4.03 4 9 4s9-1.79 9-4V7c0-2.21-4.03-4-9-4Zm0 2c3.87 0 7 1.12 7 2s-3.13 2-7 2-7-1.12-7-2 3.13-2 7-2Zm0 14c-3.87 0-7-1.12-7-2v-2.1c1.73.98 4.24 1.6 7 1.6s5.27-.62 7-1.6V17c0 .88-3.13 2-7 2Zm0-4.5c-3.87 0-7-1.12-7-2v-2.1c1.73.98 4.24 1.6 7 1.6s5.27-.62 7-1.6v2.1c0 .88-3.13 2-7 2Z",
    figma:
      "M15.852 8.981h-4.588V0h4.588c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.491-4.49 4.491zM12.735 7.51h3.117c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-3.117V7.51zm0 1.471H8.148c-2.476 0-4.49-2.014-4.49-4.49S5.672 0 8.148 0h4.588v8.981zm-4.587-7.51c-1.665 0-3.019 1.355-3.019 3.019s1.354 3.02 3.019 3.02h3.117V1.471H8.148zm4.587 15.019H8.148c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h4.588v8.98zM8.148 8.981c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V8.981H8.148zM8.172 24c-2.489 0-4.515-2.014-4.515-4.49s2.014-4.49 4.49-4.49h4.588v4.441c0 2.503-2.047 4.539-4.563 4.539zm-.024-7.51a3.023 3.023 0 0 0-3.019 3.019c0 1.665 1.365 3.019 3.044 3.019 1.705 0 3.093-1.376 3.093-3.068v-2.97H8.148zm7.704 0h-.098c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h.098c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.49-4.49 4.49zm-.097-7.509c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h.098c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-.098z",
    vercel: "M24 22.525H0l12-21.05 12 21.05z",
    hubspot:
      "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z",
    docker:
      "M13.983 11.078h2.119a.186.186 0 00.186-.185V9.006a.186.186 0 00-.186-.186h-2.119a.185.185 0 00-.185.185v1.888c0 .102.083.185.185.185m-2.954-5.43h2.118a.186.186 0 00.186-.186V3.574a.186.186 0 00-.186-.185h-2.118a.185.185 0 00-.185.185v1.888c0 .102.082.185.185.185m0 2.716h2.118a.187.187 0 00.186-.186V6.29a.186.186 0 00-.186-.185h-2.118a.185.185 0 00-.185.185v1.887c0 .102.082.185.185.186m-2.93 0h2.12a.186.186 0 00.184-.186V6.29a.185.185 0 00-.185-.185H8.1a.185.185 0 00-.185.185v1.887c0 .102.083.185.185.186m-2.964 0h2.119a.186.186 0 00.185-.186V6.29a.185.185 0 00-.185-.185H5.136a.186.186 0 00-.186.185v1.887c0 .102.084.185.186.186m5.893 2.715h2.118a.186.186 0 00.186-.185V9.006a.186.186 0 00-.186-.186h-2.118a.185.185 0 00-.185.185v1.888c0 .102.082.185.185.185m-2.93 0h2.12a.185.185 0 00.184-.185V9.006a.185.185 0 00-.184-.186h-2.12a.185.185 0 00-.184.185v1.888c0 .102.083.185.185.185m-2.964 0h2.119a.185.185 0 00.185-.185V9.006a.185.185 0 00-.184-.186h-2.12a.186.186 0 00-.186.186v1.887c0 .102.084.185.186.185m-2.92 0h2.12a.185.185 0 00.184-.185V9.006a.185.185 0 00-.184-.186h-2.12a.185.185 0 00-.184.185v1.888c0 .102.082.185.185.185M23.763 9.89c-.065-.051-.672-.51-1.954-.51-.338.001-.676.03-1.01.087-.248-1.7-1.653-2.53-1.716-2.566l-.344-.199-.226.327c-.284.438-.49.922-.612 1.43-.23.97-.09 1.882.403 2.661-.595.332-1.55.413-1.744.42H.751a.751.751 0 00-.75.748 11.376 11.376 0 00.692 4.062c.545 1.428 1.355 2.48 2.41 3.124 1.18.723 3.1 1.137 5.275 1.137.983.003 1.963-.086 2.93-.266a12.248 12.248 0 003.823-1.389c.98-.567 1.86-1.288 2.61-2.136 1.252-1.418 1.998-2.997 2.553-4.4h.221c1.372 0 2.215-.549 2.68-1.009.309-.293.55-.65.707-1.046l.098-.288Z",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={paths[id]} />
    </svg>
  );
}

// 3x7 architectural lattice (21 cells) with outer cells fading gently via radial mask
const LATTICE_CELLS: (
  | { kind: "logo"; id: MonoLogoId; name: string }
  | { kind: "mcp" }
  | { kind: "empty" }
)[] = [
  { kind: "empty" },
  { kind: "logo", id: "gmail", name: "Gmail" },
  { kind: "logo", id: "slack", name: "Slack" },
  { kind: "logo", id: "notion", name: "Notion" },
  { kind: "logo", id: "linear", name: "Linear" },
  { kind: "logo", id: "github", name: "GitHub" },
  { kind: "empty" },

  { kind: "logo", id: "discord", name: "Discord" },
  { kind: "logo", id: "stripe", name: "Stripe" },
  { kind: "logo", id: "supabase", name: "Supabase" },
  { kind: "mcp" },
  { kind: "logo", id: "cloudflare", name: "Cloudflare" },
  { kind: "logo", id: "postgres", name: "PostgreSQL" },
  { kind: "logo", id: "telegram", name: "Telegram" },

  { kind: "empty" },
  { kind: "logo", id: "matrix", name: "Matrix" },
  { kind: "logo", id: "figma", name: "Figma" },
  { kind: "logo", id: "vercel", name: "Vercel" },
  { kind: "logo", id: "hubspot", name: "HubSpot" },
  { kind: "logo", id: "docker", name: "Docker" },
  { kind: "empty" },
];

// 24-hour chronometer semicircle geometry (180 deg arc from left to right)
const DIAL_TICKS = Array.from({ length: 49 }, (_, i) => i);

function polar(cx: number, cy: number, r: number, hour: number) {
  // hour 0 -> 180deg (left), hour 12 -> 90deg (top), hour 24 -> 0deg (right)
  const rad = Math.PI - (hour / 24) * Math.PI;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

export function WhatAcestesDoes({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [approvalState, setApprovalState] = useState<"waiting" | "approved" | "declined">("waiting");

  const dialEvents = [
    { hour: 3, time: "03:00", label: zh ? "数据库校验" : "DB restore", active: false },
    { hour: 8.5, time: "08:30", label: zh ? "每日早报" : "Briefing", active: true },
    { hour: 19, time: "19:00", label: zh ? "证书巡检" : "Cert watch", active: false },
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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ================================================================ */}
        {/* Card 1 (7 cols) - Swiss hairline segmented capacity meters       */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          {/* Open hairline telemetry stage */}
          <div className="relative flex h-[228px] flex-col justify-center px-7 pt-6 sm:h-[244px] sm:px-9">
            <div className="divide-y divide-fg/[0.07]">
              {PLAN_ROWS.map((row) => {
                const filledCount = Math.round((row.pct / 100) * METER_TICKS.length);
                return (
                  <div
                    key={row.name}
                    className="grid grid-cols-[minmax(0,118px)_1fr_36px] items-center gap-4 py-3.5 sm:grid-cols-[140px_1fr_42px] sm:gap-6"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BrandIcon name={row.brand} size={14} className="shrink-0 text-fg/75" />
                      <span className="truncate text-[13px] font-medium tracking-[-0.01em] text-fg/90">
                        {row.name}
                      </span>
                    </div>

                    {/* Precision vertical tick meter */}
                    <div className="flex items-center justify-between gap-[3px]" aria-hidden="true">
                      {METER_TICKS.map((t) => {
                        const lit = t < filledCount;
                        return (
                          <span
                            key={t}
                            className={`h-3 w-[1.5px] rounded-full transition-colors ${
                              lit
                                ? row.warn
                                  ? "bg-amber-500/85"
                                  : "bg-fg/80"
                                : "bg-fg/[0.1]"
                            }`}
                          />
                        );
                      })}
                    </div>

                    <span
                      className={`text-right font-mono text-[11.5px] tabular-nums ${
                        row.warn ? "text-amber-600 dark:text-amber-400" : "text-subtle"
                      }`}
                    >
                      {row.pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "自带你已有的 AI 订阅与配额面板" : "Bring your own AI plans, all in one place"}
            </h3>
            <p className="mt-1.5 max-w-[54ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "把 Claude Code、Codex、Antigravity、Grok 和本地模型放在同一张实时配额表里，桌面端零加价。"
                : "Track 5-hour and weekly usage across Claude Code, Codex, Antigravity, Grok and local models side by side, with zero markup on desktop."}
            </p>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 2 (5 cols) - Architectural command gate & masked secret     */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="relative flex h-[228px] flex-col items-center justify-center overflow-hidden px-7 pt-6 sm:h-[244px] sm:px-8">
            {/* Subtle radial hairline rule field fading into card floor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_70%_65%_at_50%_50%,black_15%,transparent_85%)]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
            />

            {/* Floating borderless command rail */}
            <div className="relative z-10 w-full max-w-[360px]">
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-panel/90 px-4 py-3 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.35)] ring-1 ring-inset ring-fg/[0.1] backdrop-blur-sm">
                <div className="min-w-0 truncate font-mono text-[12px] text-fg/90">
                  <span className="mr-2 text-subtle select-none">$</span>
                  <span>deploy --key </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-fg/[0.07] px-1.5 py-0.5 text-[11.5px] text-fg">
                    <Icon icon={LockPasswordIcon} size={11} strokeWidth={2} className="shrink-0 text-subtle" />
                    <span>{"{{secret:stripe}}"}</span>
                  </span>
                </div>
              </div>

              {/* Clean floating gate actions below */}
              <div className="mt-4 flex h-9 items-center justify-center gap-2">
                {approvalState === "waiting" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setApprovalState("approved")}
                      className="inline-flex h-8 items-center rounded-full bg-fg px-4 text-[12.5px] font-medium text-bg transition-opacity hover:opacity-85"
                    >
                      {zh ? "允许执行" : "Allow"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalState("declined")}
                      className="inline-flex h-8 items-center rounded-full px-4 text-[12.5px] font-medium text-muted ring-1 ring-inset ring-fg/[0.12] transition-colors hover:bg-fg/[0.05] hover:text-fg"
                    >
                      {zh ? "拒绝" : "Decline"}
                    </button>
                  </>
                ) : (
                  <div className="inline-flex items-center gap-3 rounded-full bg-fg/[0.05] px-3.5 py-1.5 text-[12px]">
                    <span className="font-mono text-fg/85">
                      {approvalState === "approved"
                        ? zh ? "已放行 · prod-1" : "Allowed · prod-1"
                        : zh ? "已拒绝" : "Declined"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApprovalState("waiting")}
                      aria-label={zh ? "重置示例" : "Reset preview"}
                      className="inline-flex items-center text-subtle transition-colors hover:text-fg"
                    >
                      <Icon icon={RefreshIcon} size={12} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "敏感操作先确认，密钥永不明文" : "Approval cards before changes run"}
            </h3>
            <p className="mt-1.5 max-w-[42ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "执行敏感命令前会完整展示原文和目标主机，密钥以单向占位符屏蔽，模型永远看不到明文。"
                : "Sensitive calls pause above the composer with the exact command and target host. Secrets stay masked as one-way references."}
            </p>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 3 (5 cols, #channels) - Depth-layered ambient message rail  */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="channels"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="relative flex h-[228px] flex-col justify-center overflow-hidden px-6 pt-4 sm:h-[244px] sm:px-8">
            <div className="space-y-2.5 [mask-image:linear-gradient(to_bottom,transparent_0%,black_24%,black_78%,transparent_100%)]">
              {/* Receded top message (Slack) */}
              <div className="mx-3 flex items-center gap-3 rounded-2xl bg-fg/[0.025] px-4 py-2.5 opacity-50 ring-1 ring-inset ring-fg/[0.05]">
                <ChannelMark name="slack" tone="mono" size={14} className="shrink-0 text-fg/70" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">
                  {zh ? "@acestes 检查 staging 日志" : "@acestes check staging logs"}
                </span>
                <span className="shrink-0 font-mono text-[10.5px] text-subtle">09:14</span>
              </div>

              {/* Focal active message (Telegram -> Acestes bot) */}
              <div className="flex items-center gap-3 rounded-2xl bg-fg/[0.055] px-4 py-3.5 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.4)] ring-1 ring-inset ring-fg/[0.11]">
                <ChannelMark name="telegram" tone="mono" size={16} className="shrink-0 text-fg" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">
                  {zh ? "测试通过后部署 v3.5" : "Deploy v3.5 once tests pass"}
                </span>
                <StillFace shape="squircle" from="#52525b" to="#18181b" mono size={20} />
              </div>

              {/* Receded bottom message (Discord) */}
              <div className="mx-3 flex items-center gap-3 rounded-2xl bg-fg/[0.025] px-4 py-2.5 opacity-50 ring-1 ring-inset ring-fg/[0.05]">
                <ChannelMark name="discord" tone="mono" size={14} className="shrink-0 text-fg/70" />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted">
                  /status prod-1
                </span>
                <span className="shrink-0 font-mono text-[10.5px] text-subtle">09:18</span>
              </div>
            </div>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
                {zh ? "走到哪都能直接派活" : "Message it from anywhere"}
              </h3>
              <a
                href={localePath(locale, "/channels")}
                className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-muted transition-colors hover:text-fg"
              >
                <span>{zh ? "全部渠道" : "Channels"}</span>
                <Icon icon={ArrowRight01Icon} size={13} strokeWidth={2} />
              </a>
            </div>
            <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "一键接入 Telegram、Slack、Discord、Teams、WhatsApp 与 Matrix，在聊天软件里直接派活。"
                : "Pair Telegram, Slack, Discord, Teams or WhatsApp in seconds so your bots answer and ask for approval wherever you chat."}
            </p>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 4 (7 cols, #devices) - Architectural 3-plane device horizon */}
        {/* ================================================================ */}
        <article
          data-bento-card
          id="devices"
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="relative h-[228px] overflow-hidden sm:h-[244px]">
            {/* Soft bottom dissolve mask so architectural planes emerge cleanly from the matte floor */}
            <div className="relative flex h-full w-full items-end justify-center px-6 pb-6 [mask-image:linear-gradient(to_bottom,black_68%,transparent_100%)] sm:px-10">
              {/* Shared horizon baseline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-6 h-px bg-gradient-to-r from-transparent via-fg/[0.14] to-transparent"
              />

              {/* Left receded elevation: macOS laptop */}
              <div className="hidden w-[30%] -mr-5 mb-2 flex-col items-center opacity-55 sm:flex">
                <div className="flex h-[112px] w-full flex-col justify-between rounded-t-xl bg-fg/[0.03] p-3.5 ring-1 ring-inset ring-fg/[0.09]">
                  <span className="font-mono text-[10px] tracking-wide text-subtle">macOS</span>
                  <OSIcon os="mac" size={18} className="self-center text-fg/70" />
                  <span className="h-px w-full bg-fg/[0.06]" />
                </div>
                <div className="h-[3px] w-[108%] rounded-full bg-fg/[0.14]" />
              </div>

              {/* Center foreground elevation: Always-on Cloud desktop */}
              <div className="relative z-10 flex w-full max-w-[340px] flex-col rounded-t-2xl bg-panel shadow-[0_-16px_44px_-16px_rgba(0,0,0,0.5)] ring-1 ring-inset ring-fg/[0.14] sm:w-[48%]">
                {/* Minimal window chrome */}
                <div className="flex items-center justify-between border-b border-fg/[0.07] px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="size-1.5 rounded-full bg-fg/20" />
                    <span className="size-1.5 rounded-full bg-fg/20" />
                    <span className="size-1.5 rounded-full bg-fg/20" />
                  </div>
                  <span className="font-mono text-[10.5px] text-subtle">cloud.tryacestes.com</span>
                  <span className="font-mono text-[10px] text-fg/70">24/7</span>
                </div>

                {/* Open subtle grid interior */}
                <div className="relative flex h-[126px] items-center justify-center overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-45"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                  <div className="relative flex items-center gap-2.5 rounded-full bg-panel/90 px-3.5 py-1.5 ring-1 ring-inset ring-fg/[0.1]">
                    <Icon icon={CloudIcon} size={15} strokeWidth={1.7} className="text-fg" />
                    <span className="text-[12px] font-medium text-fg">
                      {zh ? "云端桌面" : "Cloud desktop"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right receded elevation: Windows workstation */}
              <div className="hidden w-[30%] -ml-5 mb-2 flex-col items-center opacity-55 sm:flex">
                <div className="flex h-[112px] w-full flex-col justify-between rounded-t-xl bg-fg/[0.03] p-3.5 ring-1 ring-inset ring-fg/[0.09]">
                  <span className="text-right font-mono text-[10px] tracking-wide text-subtle">
                    Windows
                  </span>
                  <OSIcon os="windows" size={16} className="self-center text-fg/70" />
                  <span className="h-px w-full bg-fg/[0.06]" />
                </div>
                <div className="h-[3px] w-10 rounded-full bg-fg/[0.14]" />
              </div>
            </div>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "你的所有电脑，本地与云端一体" : "Your computers, local and in the cloud"}
            </h3>
            <p className="mt-1.5 max-w-[54ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "在聊天旁边直接查看云电脑实时桌面与文件，或把家里和公司的 Mac、Windows、Linux 连成统一机队。"
                : "Watch your bot's live cloud computer and edit its files right beside chat, or pair your own Mac, Windows and Linux fleet."}
            </p>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 5 (7 cols) - Radially masked 1px monochrome icon lattice    */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-7"
        >
          <div className="relative h-[228px] overflow-hidden sm:h-[244px]">
            <div
              className="grid h-full w-full grid-cols-7 grid-rows-3 [mask-image:radial-gradient(ellipse_78%_84%_at_50%_50%,black_32%,transparent_94%)]"
            >
              {LATTICE_CELLS.map((cell, idx) => {
                const baseCell =
                  "relative flex items-center justify-center border-r border-b border-fg/[0.07] [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0";
                if (cell.kind === "empty") {
                  return <div key={idx} className={baseCell} aria-hidden="true" />;
                }
                if (cell.kind === "mcp") {
                  return (
                    <a
                      key={idx}
                      href={localePath(locale, "/connectors")}
                      aria-label={zh ? "查看全部 180+ 连接器与 MCP" : "View all 180+ connectors and MCP"}
                      className={`${baseCell} bg-fg/[0.05] transition-colors hover:bg-fg/[0.09]`}
                    >
                      <span className="font-mono text-[12px] font-semibold tracking-[0.08em] text-fg">
                        MCP
                      </span>
                    </a>
                  );
                }
                return (
                  <div
                    key={idx}
                    title={cell.name}
                    className={`${baseCell} text-fg/55 transition-colors duration-200 hover:bg-fg/[0.03] hover:text-fg`}
                  >
                    <MonoConnectorLogo id={cell.id} size={18} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
                {zh ? "180+ 连接器与任意 MCP 服务" : "180+ connectors and any MCP server"}
              </h3>
              <a
                href={localePath(locale, "/connectors")}
                className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-muted transition-colors hover:text-fg"
              >
                <span>{zh ? "浏览全部" : "Browse all"}</span>
                <Icon icon={ArrowRight01Icon} size={13} strokeWidth={2} />
              </a>
            </div>
            <p className="mt-1.5 max-w-[52ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "内置常用应用一键连接目录，同时支持直接搜索官方 MCP 注册表或添加本地服务。"
                : "Browse the built-in catalog for 1-click OAuth apps like Gmail, Slack, Notion and Linear, or add any local or remote MCP server."}
            </p>
          </div>
        </article>

        {/* ================================================================ */}
        {/* Card 6 (5 cols) - Braun-inspired 24-hour chronometer arc         */}
        {/* ================================================================ */}
        <article
          data-bento-card
          className="matte-card flex flex-col justify-between overflow-hidden lg:col-span-5"
        >
          <div className="relative flex h-[228px] items-end justify-center overflow-hidden px-5 pt-4 sm:h-[244px]">
            <svg
              viewBox="0 0 400 205"
              className="h-full w-full max-w-[400px] text-fg"
              fill="none"
              aria-hidden="true"
            >
              {/* Outer fine guide arc */}
              <path
                d="M 52 184 A 148 148 0 0 1 348 184"
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
              {/* Inner quiet companion arc */}
              <path
                d="M 88 184 A 112 112 0 0 1 312 184"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1"
              />

              {/* 48 precision radial half-hour ticks along the 24-hour semicircle */}
              {DIAL_TICKS.map((step) => {
                const hour = step * 0.5;
                const major = step % 12 === 0; // 00, 06, 12, 18, 24
                const mid = step % 4 === 0;
                const innerR = major ? 136 : mid ? 141 : 144;
                const p1 = polar(200, 184, innerR, hour);
                const p2 = polar(200, 184, 148, hour);
                return (
                  <line
                    key={step}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="currentColor"
                    strokeOpacity={major ? 0.42 : mid ? 0.2 : 0.1}
                    strokeWidth={major ? 1.25 : 1}
                  />
                );
              })}

              {/* Subtle radial sweep hand at 08:30 */}
              {(() => {
                const tip = polar(200, 184, 148, 8.5);
                return (
                  <line
                    x1="200"
                    y1="184"
                    x2={tip.x}
                    y2={tip.y}
                    stroke="currentColor"
                    strokeOpacity="0.16"
                    strokeWidth="1"
                  />
                );
              })()}

              {/* Scheduled job markers positioned along the arc */}
              {dialEvents.map((ev) => {
                const dot = polar(200, 184, 148, ev.hour);
                const labelPt = polar(200, 184, 168, ev.hour);
                const align = ev.hour < 10 ? "end" : ev.hour > 14 ? "start" : "middle";
                return (
                  <g key={ev.time}>
                    {ev.active && (
                      <circle cx={dot.x} cy={dot.y} r="7" fill="currentColor" fillOpacity="0.12" />
                    )}
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={ev.active ? 3.2 : 2.5}
                      fill="currentColor"
                      fillOpacity={ev.active ? 0.95 : 0.55}
                    />
                    <text
                      x={labelPt.x + (align === "end" ? -4 : align === "start" ? 4 : 0)}
                      y={labelPt.y + 3}
                      textAnchor={align}
                      fill="currentColor"
                      fillOpacity={ev.active ? 0.85 : 0.48}
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {ev.time}
                    </text>
                  </g>
                );
              })}

              {/* Quiet centered 24/7 readout */}
              <text
                x="200"
                y="162"
                textAnchor="middle"
                fill="currentColor"
                fillOpacity="0.88"
                fontSize="26"
                fontWeight="500"
                letterSpacing="-0.04em"
                fontFamily="var(--font-display)"
              >
                24/7
              </text>
              <text
                x="200"
                y="180"
                textAnchor="middle"
                fill="currentColor"
                fillOpacity="0.4"
                fontSize="10"
                letterSpacing="0.08em"
                fontFamily="var(--font-mono)"
              >
                {zh ? "自动巡航" : "AUTONOMOUS"}
              </text>
            </svg>
          </div>

          <div className="px-7 pt-2 pb-7 sm:px-8 sm:pb-8">
            <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
              {zh ? "按时间表自动运行的定时任务" : "Schedules that run 24/7"}
            </h3>
            <p className="mt-1.5 max-w-[42ch] text-[14.5px] leading-[1.55] text-muted">
              {zh
                ? "给任意机器人配置重复例行任务，按时间表在后台持续执行。"
                : "Give any bot a recurring schedule that runs quietly in the background around the clock."}
            </p>
          </div>
        </article>
      </div>
    </Section>
  );
}
