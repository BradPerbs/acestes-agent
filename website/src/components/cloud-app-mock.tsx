"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Attachment01Icon,
  BrainIcon,
  Cancel01Icon,
  ComputerIcon,
  CreditCardIcon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  Home01Icon,
  ImageAdd01Icon,
  KanbanIcon,
  Layers01Icon,
  LinkSquare02Icon,
  LockIcon,
  Maximize01Icon,
  Mic01Icon,
  MoreHorizontalIcon,
  PlugSocketIcon,
  PlusSignIcon,
  RefreshIcon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
  SidebarLeftIcon,
  SlidersHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { BrandIcon, Icon } from "./icon";
import { CloudPhoneMock } from "./cloud-phone-mock";
import { LiveFace } from "./live-face";
import { StillFace } from "./still-face";

/*
 * Pixel-faithful replica of Acestes Cloud (cloud.tryacestes.com) inside a real
 * dark-mode macOS Safari window. Built directly from acestes-cloud's real
 * shell components: CloudTitleBar, CloudSidebar (Bots mode with left 46px icon
 * rail + Bots column + vertical CloudSidebarFooter), CloudConversationView
 * (unified #0a0a0a card holding chat + docked CloudSandboxWorkspace separated
 * by a hairline), and CloudStatusBar (omitted on Cloud).
 */

const W = 1200;
const H = 800;

const RAISED = "#0a0a0a";
const CONTROL = "#141414";
const GROUND = "linear-gradient(to bottom, rgb(255 255 255 / 0.025), rgb(255 255 255 / 0) 420px)";
const LIST_FADE =
  "linear-gradient(to bottom, #000 calc(100% - 56px), rgb(0 0 0 / 0.85) calc(100% - 36px), rgb(0 0 0 / 0.35) calc(100% - 16px), transparent)";
const MONO = "font-[family-name:var(--font-app-mono)]";
const SAFARI_SANS = "font-[-apple-system,BlinkMacSystemFont,'SF_Pro_Text',var(--font-sans)]";

const RING = 2 * Math.PI * 7;
const ringFill = (percent: number) => `${(percent / 100) * RING} ${RING}`;

type WorkspaceTab = "preview" | "files" | "desktop";

type ChatMessage = {
  role: "user" | "assistant";
  content: ReactNode;
};

type CloudBot = {
  id: string;
  name: string;
  preview: string;
  time: string;
  finished?: boolean;
  shape: ShapeId;
  from: string;
  to: string;
  mode: { label: "Yolo Mode" | "Full Access" | "Workspace only"; loud: boolean };
  messages: ChatMessage[];
  model: { brand: "claude" | "grok" | "gemini"; label: string; effort: string };
  defaultTab: WorkspaceTab;
};

const BOTS: CloudBot[] = [
  {
    id: "builder",
    name: "App Builder",
    preview: "Live on port 5173. All 5 endpoints healthy.",
    time: "16:14",
    shape: "squircle",
    from: "#7C3AED",
    to: "#C084FC",
    mode: { label: "Yolo Mode", loud: true },
    messages: [
      {
        role: "user",
        content: "Build a live status page for our API endpoints, start the dev server and expose the preview.",
      },
      {
        role: "assistant",
        content: (
          <>
            <strong className="font-semibold text-white">Live on port 5173.</strong> All 5 endpoints are healthy and
            refreshing every 30 seconds. Check the <strong className="font-medium text-white">Preview</strong> tab on
            the right or share the HTTPS link.
          </>
        ),
      },
      {
        role: "user",
        content: "Add latency pills for each region and keep it running overnight.",
      },
      {
        role: "assistant",
        content: (
          <>
            Done. Added region latency badges and left the dev server running on your persistent Spaceyard VM so the
            preview stays up anytime you open it.
          </>
        ),
      },
    ],
    model: { brand: "claude", label: "Opus 5.5", effort: "High" },
    defaultTab: "desktop",
  },
  {
    id: "watch",
    name: "Server Watch",
    preview: "Cleared 14 GB logs on shop-1, back to 200 OK.",
    time: "03:16",
    finished: true,
    shape: "triangle",
    from: "#059669",
    to: "#34D399",
    mode: { label: "Full Access", loud: true },
    messages: [
      {
        role: "user",
        content: "Watch prod servers overnight. Clear old logs if disk passes 90% and message me on Telegram.",
      },
      {
        role: "assistant",
        content: (
          <>
            At <strong className="font-semibold text-white">03:12</strong>,{" "}
            <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>shop-1</code> hit 94% disk. I
            cleared 14 GB of old logs, verified HTTP 200 and sent a summary to your Telegram.
          </>
        ),
      },
      {
        role: "user",
        content: "How is disk usage looking now?",
      },
      {
        role: "assistant",
        content: (
          <>
            Sitting at <strong className="font-semibold text-white">61%</strong> across all three nodes. I will keep
            checking every 5 minutes.
          </>
        ),
      },
    ],
    model: { brand: "grok", label: "Grok", effort: "High" },
    defaultTab: "desktop",
  },
  {
    id: "brief",
    name: "Morning Brief",
    preview: "4 PRs merged, $4,280 Stripe (+18%), 2 tickets.",
    time: "08:00",
    shape: "halo",
    from: "#D97706",
    to: "#FBBF24",
    mode: { label: "Workspace only", loud: false },
    messages: [
      {
        role: "user",
        content: "Every weekday at 08:00 check GitHub PRs, Stripe revenue and open Linear tickets.",
      },
      {
        role: "assistant",
        content: (
          <>
            <strong className="font-semibold text-white">Today&apos;s brief is ready:</strong> 4 PRs merged overnight,
            $4,280 in new Stripe subscriptions (+18%), and 2 priority tickets waiting in Linear.
          </>
        ),
      },
      {
        role: "user",
        content: "Save a copy in our briefs folder too.",
      },
      {
        role: "assistant",
        content: (
          <>
            Saved to{" "}
            <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>briefs/2026-12-15.md</code> and
            scheduled the same format for tomorrow at 08:00.
          </>
        ),
      },
    ],
    model: { brand: "gemini", label: "Gemini Neon", effort: "Medium" },
    defaultTab: "files",
  },
  {
    id: "telegram",
    name: "Telegram Ops",
    preview: "Paired with @acestes_ops_bot and online 24/7.",
    time: "Yesterday",
    shape: "spark",
    from: "#307AF0",
    to: "#38D2F2",
    mode: { label: "Yolo Mode", loud: true },
    messages: [
      {
        role: "user",
        content: "Pair this bot with @acestes_ops_bot so I can run tasks and check deploys from my phone.",
      },
      {
        role: "assistant",
        content: (
          <>
            <strong className="font-semibold text-white">Paired and online 24/7.</strong> Message{" "}
            <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>@acestes_ops_bot</code> from your
            phone anytime, even while your laptop is closed.
          </>
        ),
      },
    ],
    model: { brand: "claude", label: "Opus 5.5", effort: "High" },
    defaultTab: "desktop",
  },
  {
    id: "research",
    name: "Competitor Desk",
    preview: "Updated pricing comparison in Notion.",
    time: "Mon",
    shape: "orb",
    from: "#E11D48",
    to: "#FB7185",
    mode: { label: "Workspace only", loud: false },
    messages: [
      {
        role: "user",
        content: "Track competitor pricing changes every Monday morning and update our Notion comparison sheet.",
      },
      {
        role: "assistant",
        content: (
          <>
            <strong className="font-semibold text-white">Matrix updated.</strong> Two competitors raised team tiers by
            15% this week; notes and screenshots are saved in Notion.
          </>
        ),
      },
    ],
    model: { brand: "gemini", label: "Gemini Neon", effort: "High" },
    defaultTab: "files",
  },
  {
    id: "docs",
    name: "Release Notes",
    preview: "Drafted v3.4.8 changelog from 14 commits.",
    time: "Sun",
    shape: "squircle",
    from: "#0EA5E9",
    to: "#7DD3FC",
    mode: { label: "Workspace only", loud: false },
    messages: [
      {
        role: "user",
        content: "Draft clean release notes for v3.4.8 from the commits merged since last Friday.",
      },
      {
        role: "assistant",
        content: (
          <>
            <strong className="font-semibold text-white">Draft ready.</strong> Grouped 14 commits into Highlights, Cloud
            Sync, and Fixes in plain language.
          </>
        ),
      },
    ],
    model: { brand: "claude", label: "Opus 5.5", effort: "Medium" },
    defaultTab: "files",
  },
];

const SERVICES = [
  { name: "API Gateway", region: "eu-west", latency: "18 ms", uptime: "99.99%" },
  { name: "Spaceyard VMs", region: "eu-central", latency: "42 ms", uptime: "99.98%" },
  { name: "Telegram Relay", region: "global", latency: "24 ms", uptime: "100.0%" },
  { name: "Model Router", region: "us-east", latency: "31 ms", uptime: "99.97%" },
  { name: "Billing & Auth", region: "global", latency: "15 ms", uptime: "100.0%" },
];

const SANDBOX_FILES = [
  { name: "src", kind: "dir" as const, size: "" },
  { name: "public", kind: "dir" as const, size: "" },
  { name: "App.tsx", kind: "file" as const, size: "3.4 KB", active: true },
  { name: "endpoints.ts", kind: "file" as const, size: "1.1 KB" },
  { name: "package.json", kind: "file" as const, size: "612 B" },
  { name: "vite.config.ts", kind: "file" as const, size: "428 B" },
];

/* ------------------------------------------------------------------ */
/* Authentic macOS Safari Dark Mode Window Chrome                      */
/* ------------------------------------------------------------------ */

function SafariChrome({ activeTitle }: { activeTitle: string }) {
  return (
    <div className={`shrink-0 ${SAFARI_SANS}`}>
      {/* Primary Safari Unified Toolbar (macOS Sequoia/Sonoma Dark) */}
      <div
        className="relative flex h-[44px] items-center justify-between border-b border-black/60 px-3.5"
        style={{
          background: "linear-gradient(180deg, #323236 0%, #27272a 100%)",
          boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.11)",
        }}
      >
        {/* Left: macOS traffic lights + Safari sidebar + Back/Forward */}
        <div className="flex items-center">
          <div className="flex items-center gap-[8px]">
            <span
              className="size-[12px] rounded-full bg-[#ff5f57]"
              style={{ boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.28)" }}
            />
            <span
              className="size-[12px] rounded-full bg-[#febc2e]"
              style={{ boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.25)" }}
            />
            <span
              className="size-[12px] rounded-full bg-[#28c840]"
              style={{ boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.25)" }}
            />
          </div>

          {/* Safari Sidebar toggle + Tab Groups chevron */}
          <div className="ml-5 flex items-center gap-0.5 text-[#a1a1a8]">
            <svg width="17" height="15" viewBox="0 0 18 15" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
              <rect x="1.25" y="1.5" width="15.5" height="12" rx="2.5" />
              <line x1="6" y1="1.5" x2="6" y2="13.5" />
              <line x1="3" y1="4.5" x2="4.5" y2="4.5" strokeLinecap="round" />
              <line x1="3" y1="7" x2="4.5" y2="7" strokeLinecap="round" />
              <line x1="3" y1="9.5" x2="4.5" y2="9.5" strokeLinecap="round" />
            </svg>
            <svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 3.75 5 6.25l2.5-2.5" />
            </svg>
          </div>

          {/* Safari Back / Forward */}
          <div className="ml-4 flex items-center gap-3 text-[#a1a1a8]">
            <svg width="9" height="14" viewBox="0 0 9 15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7.5 1.5 1.75 7.5 7.5 13.5" />
            </svg>
            <svg width="9" height="14" viewBox="0 0 9 15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-35" aria-hidden="true">
              <path d="M1.5 1.5 7.25 7.5 1.5 13.5" />
            </svg>
          </div>
        </div>

        {/* Center: Privacy Report shield + Smart Search / URL bar */}
        <div className="flex items-center gap-2.5">
          {/* Safari Privacy Shield */}
          <svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="#98989f" strokeWidth="1.25" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 1.25 1.75 3.35v4.3c0 3.35 2.25 5.95 5.25 7.1 3-1.15 5.25-3.75 5.25-7.1v-4.3L7 1.25Z" />
            <path d="M7 1.5v13" strokeOpacity="0.45" />
          </svg>

          {/* Smart Search Field */}
          <div
            className="flex h-[28px] w-[468px] items-center justify-between rounded-[8px] border border-white/[0.08] bg-[#1a1a1d] px-2.5"
            style={{ boxShadow: "inset 0 1px 1px rgb(0 0 0 / 0.35)" }}
          >
            {/* Safari Page Menu icon */}
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="#8e8e95" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
              <rect x="2" y="2" width="10" height="5.5" rx="1.2" />
              <line x1="2.5" y1="10" x2="11.5" y2="10" />
              <line x1="2.5" y1="12.2" x2="8.5" y2="12.2" />
            </svg>

            {/* Lock + Domain */}
            <div className="flex items-center gap-1.5">
              <svg width="9" height="11" viewBox="0 0 10 12" fill="#8e8e95" aria-hidden="true">
                <path d="M5 1a2.5 2.5 0 0 0-2.5 2.5V5H2a1 1 0 0 0-1 1v4.5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-.5V3.5A2.5 2.5 0 0 0 5 1Zm-1.3 4V3.5a1.3 1.3 0 1 1 2.6 0V5H3.7Z" />
              </svg>
              <span className="text-[12.5px] font-normal tracking-[-0.005em] text-[#ebebef]">
                cloud.tryacestes.com
              </span>
            </div>

            {/* Safari Reload */}
            <svg width="12" height="13" viewBox="0 0 14 14" fill="none" stroke="#8e8e95" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11.3 7.35a4.35 4.35 0 1 1-1.15-3.35" />
              <path d="M10.4 1.8v2.55H7.85" />
            </svg>
          </div>
        </div>

        {/* Right: Share + New Tab + Tab Overview */}
        <div className="flex items-center gap-4 text-[#a1a1a8]">
          {/* Share */}
          <svg width="14" height="16" viewBox="0 0 15 17" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7.5 10.5V1.5" />
            <path d="M4.5 4.25 7.5 1.25l3 3" />
            <path d="M4.75 6.25H3a1.5 1.5 0 0 0-1.5 1.5v6.5A1.5 1.5 0 0 0 3 15.75h9a1.5 1.5 0 0 0 1.5-1.5v-6.5a1.5 1.5 0 0 0-1.5-1.5h-1.75" />
          </svg>

          {/* New Tab (+) */}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" aria-hidden="true">
            <line x1="7" y1="2" x2="7" y2="12" />
            <line x1="2" y1="7" x2="12" y2="7" />
          </svg>

          {/* Tab Overview (double squares) */}
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
            <rect x="2" y="4.5" width="9" height="9" rx="1.8" />
            <path d="M5 4.5V3.5A1.8 1.8 0 0 1 6.8 1.7h5.7a1.8 1.8 0 0 1 1.8 1.8v5.7a1.8 1.8 0 0 1-1.8 1.8h-1" />
          </svg>
        </div>
      </div>

      {/* Safari Tab Bar */}
      <div className="grid h-[28px] grid-cols-3 border-b border-black/80 bg-[#1c1c1f] text-[11.5px]">
        {/* Active Safari Tab */}
        <div
          className="relative flex items-center justify-center gap-1.5 bg-[#2d2d31] px-3 font-medium text-[#f2f2f7]"
          style={{ boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.08)" }}
        >
          <span
            aria-hidden="true"
            className="inline-block shrink-0 bg-white/90"
            style={{
              maskImage: "url(/brand/mark.png)",
              WebkitMaskImage: "url(/brand/mark.png)",
              maskSize: "contain",
              WebkitMaskSize: "contain",
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskPosition: "center",
              WebkitMaskPosition: "center",
              width: 12,
              height: 14,
            }}
          />
          <span className="truncate">{activeTitle} - Acestes Cloud</span>
        </div>

        {/* Inactive Tab 2 */}
        <div className="flex items-center justify-center gap-1.5 border-l border-white/[0.06] px-3 text-[#8e8e95]">
          <span
            aria-hidden="true"
            className="inline-block shrink-0 bg-[#8e8e95]"
            style={{
              maskImage: "url(/brand/mark.png)",
              WebkitMaskImage: "url(/brand/mark.png)",
              maskSize: "contain",
              WebkitMaskSize: "contain",
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskPosition: "center",
              WebkitMaskPosition: "center",
              width: 11,
              height: 13,
            }}
          />
          <span className="truncate">Acestes · Your personal AI bots.</span>
        </div>

        {/* Inactive Tab 3 */}
        <div className="flex items-center justify-center gap-1.5 border-l border-white/[0.06] px-3 text-[#8e8e95]">
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
          <span className="truncate">BradPerbs/acestes-agent</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Exact Acestes Cloud Pieces                                          */
/* ------------------------------------------------------------------ */

function UsageBarsGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <line x1="6.5" y1="19" x2="6.5" y2="14" />
      <line x1="12" y1="19" x2="12" y2="5.5" />
      <line x1="17.5" y1="19" x2="17.5" y2="10.5" />
    </svg>
  );
}

function PreviewPane() {
  return (
    <div className="flex h-full flex-col bg-[#08080b]">
      {/* Exposed port + URL bar */}
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-white/[0.06] bg-[#0c0c10] px-2.5">
        <span className="inline-flex h-5 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 text-[10.5px] font-medium text-emerald-300 tabular-nums">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          :5173
        </span>
        <div className="flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-white/[0.07] bg-black/50 px-2 text-[11px] text-neutral-400">
          <Icon icon={LockIcon} size={11} strokeWidth={2} className="shrink-0 text-emerald-400" />
          <span className={`truncate ${MONO}`}>5173-sbx-4f2a.spaceyard.dev</span>
        </div>
        <span className="grid size-6 place-items-center rounded-md text-neutral-500">
          <Icon icon={RefreshIcon} size={12} strokeWidth={2} />
        </span>
        <span className="grid size-6 place-items-center rounded-md text-neutral-500">
          <Icon icon={LinkSquare02Icon} size={12} strokeWidth={2} />
        </span>
      </div>

      {/* Rendered live web app inside the Preview tab */}
      <div className="flex-1 overflow-hidden p-3.5">
        <div className="flex h-full flex-col rounded-xl border border-white/[0.08] bg-[#0d0d12] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-violet-300">Acestes API Status</p>
              <h4 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-white">
                All systems operational
              </h4>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 tabular-nums">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              99.98%
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {SERVICES.map((svc, idx) => (
              <div key={svc.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-emerald-400" />
                    <span className="font-medium text-white">{svc.name}</span>
                    <span className={`text-[10px] text-neutral-500 ${MONO}`}>{svc.region}</span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums">
                    <span className={`text-[10.5px] text-neutral-400 ${MONO}`}>{svc.latency}</span>
                    <span className="text-[10.5px] font-medium text-emerald-400">{svc.uptime}</span>
                  </div>
                </div>
                <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">
                  {Array.from({ length: 36 }, (_, i) => {
                    const blip = idx === 3 && i === 21;
                    return (
                      <span
                        key={i}
                        className={`h-2.5 flex-1 rounded-[1.5px] ${blip ? "bg-amber-400/80" : "bg-emerald-500/70"}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-neutral-500 tabular-nums">
            <span>Auto-refreshing every 30s</span>
            <span className={MONO}>Updated 2s ago</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function FilesPane() {
  return (
    <div className="flex h-full flex-col bg-[#08080b]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0c0c10] px-3 text-[11px] text-neutral-400">
        <div className={`flex items-center gap-1 ${MONO}`}>
          <span className="text-neutral-500">/</span>
          <span>workspace</span>
          <span className="text-neutral-600">/</span>
          <span className="text-white">status-page</span>
        </div>
        <span className="text-[10.5px] text-neutral-500">6 items</span>
      </div>

      <div className="divide-y divide-white/[0.04] border-b border-white/[0.06]">
        {SANDBOX_FILES.map((f) => (
          <div
            key={f.name}
            className={`flex items-center gap-2.5 px-3 py-2 text-[12px] ${
              f.active ? "bg-violet-500/10 text-white" : "text-neutral-300"
            }`}
          >
            <Icon
              icon={f.kind === "dir" ? Folder01Icon : File01Icon}
              size={14}
              strokeWidth={1.8}
              className={f.kind === "dir" ? "text-amber-400" : f.active ? "text-violet-300" : "text-neutral-500"}
            />
            <span className="flex-1 truncate font-medium">{f.name}</span>
            {f.size && <span className={`text-[10.5px] text-neutral-500 tabular-nums ${MONO}`}>{f.size}</span>}
          </div>
        ))}
      </div>

      <div className="flex-1 overflow-hidden p-3">
        <div className="h-full overflow-hidden rounded-lg border border-white/[0.07] bg-black/70">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5 text-[10.5px] text-neutral-400">
            <span className={MONO}>src/App.tsx</span>
            <span className="text-emerald-400">Saved</span>
          </div>
          <pre className={`p-3 text-[11px] leading-[1.65] text-neutral-300 ${MONO}`}>
            <code>
              <span className="text-violet-400">import</span> {"{ endpoints }"} <span className="text-violet-400">from</span>{" "}
              <span className="text-emerald-300">&quot;./endpoints&quot;</span>;{"\n"}
              {"\n"}
              <span className="text-violet-400">export function</span>{" "}
              <span className="text-sky-300">StatusDashboard</span>() {"{"}
              {"\n"}
              {"  "}const checks = useLiveChecks(endpoints, 30_000);{"\n"}
              {"  "}const healthy = checks.every((c) =&gt; c.ok);{"\n"}
              {"\n"}
              {"  "}return ({"\n"}
              {"    "}&lt;<span className="text-sky-300">main</span> className=<span className="text-emerald-300">&quot;status-shell&quot;</span>&gt;{"\n"}
              {"      "}&lt;<span className="text-sky-300">Header</span> ok={"{healthy}"} /&gt;{"\n"}
              {"      "}&lt;<span className="text-sky-300">ServiceGrid</span> items={"{checks}"} /&gt;{"\n"}
              {"    "}&lt;/<span className="text-sky-300">main</span>&gt;{"\n"}
              {"  "});{"\n"}
              {"}"}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}

function Windows11BloomWallpaper() {
  return (
    <svg
      viewBox="0 0 640 940"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <radialGradient id="w11-bg" cx="44%" cy="54%" r="76%">
          <stop offset="0%" stopColor="#144099" />
          <stop offset="46%" stopColor="#0a1e4d" />
          <stop offset="100%" stopColor="#050b1c" />
        </radialGradient>
        <linearGradient id="w11-petal-a" x1="10%" y1="6%" x2="90%" y2="94%">
          <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.98" />
          <stop offset="35%" stopColor="#38bdf8" stopOpacity="0.94" />
          <stop offset="72%" stopColor="#1d4ed8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0c1d4a" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="w11-petal-b" x1="88%" y1="12%" x2="14%" y2="88%">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.96" />
          <stop offset="42%" stopColor="#2563eb" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0b1a44" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="w11-petal-c" x1="18%" y1="88%" x2="82%" y2="14%">
          <stop offset="0%" stopColor="#0284c7" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id="w11-petal-d" x1="12%" y1="22%" x2="88%" y2="78%">
          <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.92" />
          <stop offset="42%" stopColor="#3b82f6" stopOpacity="0.84" />
          <stop offset="100%" stopColor="#172554" stopOpacity="0.18" />
        </linearGradient>
        <filter id="w11-soft" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="w11-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="28" />
        </filter>
      </defs>

      <rect width="640" height="940" fill="url(#w11-bg)" />

      {/* Luminous blue Windows 11 Bloom center glow positioned so it shines visibly left of the iPhone */}
      <ellipse cx="265" cy="595" rx="280" ry="260" fill="#2563eb" opacity="0.46" filter="url(#w11-glow)" />

      {/* Iconic Windows 11 Bloom layered silk petals */}
      <path
        d="M270 340 C425 335 535 450 508 595 C484 725 352 785 232 748 C126 716 74 608 108 502 C140 404 196 342 270 340 Z"
        fill="url(#w11-petal-a)"
        opacity="0.84"
        filter="url(#w11-soft)"
      />
      <path
        d="M78 600 C65 478 168 392 292 426 C408 458 480 578 440 704 C404 814 278 864 176 802 C102 758 86 682 78 600 Z"
        fill="url(#w11-petal-b)"
        opacity="0.88"
      />
      <path
        d="M168 724 C106 632 146 502 256 466 C358 432 486 492 502 612 C516 718 430 818 322 816 C242 814 200 772 168 724 Z"
        fill="url(#w11-petal-c)"
        opacity="0.82"
      />
      <path
        d="M192 618 C168 540 230 468 312 478 C390 488 440 558 414 636 C388 710 298 744 236 702 C206 682 204 654 192 618 Z"
        fill="url(#w11-petal-d)"
        opacity="0.94"
      />
      <path
        d="M208 574 C244 508 346 498 400 562 C430 598 414 662 362 688 C314 712 244 694 216 646 C202 622 200 592 208 574 Z"
        fill="none"
        stroke="#e0f2fe"
        strokeOpacity="0.48"
        strokeWidth="2.5"
      />
    </svg>
  );
}

function DesktopPane() {
  const WIN_W = 640;
  const WIN_H = 880;
  const WIN_SCALE = 392 / WIN_W;

  return (
    <div className="flex h-full flex-col bg-[#08080b]">
      {/* Spaceyard Live VM Header Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0c0c10] px-3 text-[11px]">
        <div className="flex items-center gap-2 text-neutral-300">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
            <rect x="1" y="1" width="6.5" height="6.5" rx="0.6" fill="#38bdf8" />
            <rect x="8.5" y="1" width="6.5" height="6.5" rx="0.6" fill="#38bdf8" />
            <rect x="1" y="8.5" width="6.5" height="6.5" rx="0.6" fill="#0ea5e9" />
            <rect x="8.5" y="8.5" width="6.5" height="6.5" rx="0.6" fill="#0ea5e9" />
          </svg>
          <span className="font-medium text-white">win11-cloud</span>
          <span className="text-neutral-500">4 vCPU · 8 GB</span>
        </div>
        <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-white">
          Live stream
        </span>
      </div>

      {/* Authentic Scaled Windows 11 Desktop Viewport */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#050b1c] font-['Segoe_UI',system-ui,sans-serif] text-white">
        {/* Desktop Canvas (Bloom wallpaper + Desktop Icons + Windows 11 Apps) */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            className="relative origin-top-left overflow-hidden"
            style={{ width: WIN_W, height: WIN_H, transform: `scale(${WIN_SCALE})` }}
          >
            {/* Iconic Windows 11 Dark Bloom Wallpaper */}
            <Windows11BloomWallpaper />

            {/* Authentic Windows 11 Desktop Icons (left column, always visible) */}
            <div className="relative z-10 flex w-[92px] flex-col gap-5 pt-5 pl-4">
              {/* Recycle Bin */}
              <div className="flex flex-col items-center gap-1 text-center">
                <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                  <path d="M9 11h18l-1.8 20.5a2 2 0 0 1-2 1.8H12.8a2 2 0 0 1-2-1.8L9 11Z" fill="#cbd5e1" fillOpacity="0.34" stroke="#f1f5f9" strokeWidth="1.4" />
                  <path d="M12.5 14.5l1.5 13M18 14.5v13M23.5 14.5l-1.5 13" stroke="#f1f5f9" strokeOpacity="0.6" strokeWidth="1.3" strokeLinecap="round" />
                  <rect x="7" y="7.5" width="22" height="3.2" rx="1.6" fill="#f1f5f9" fillOpacity="0.92" />
                  <path d="M14 7.5V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1.5" stroke="#f1f5f9" strokeWidth="1.4" />
                </svg>
                <span className="text-[11.5px] leading-tight font-normal text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  Recycle Bin
                </span>
              </div>

              {/* Google Chrome */}
              <div className="flex flex-col items-center gap-1 text-center">
                <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                  <circle cx="18" cy="18" r="15" fill="#ea4335" />
                  <path d="M18 18 L33 18 A15 15 0 0 1 11 31.3 Z" fill="#fbbc05" />
                  <path d="M18 18 L11 31.3 A15 15 0 0 1 5.5 9.8 Z" fill="#34a853" />
                  <circle cx="18" cy="18" r="6.8" fill="#fff" />
                  <circle cx="18" cy="18" r="5.2" fill="#1a73e8" />
                </svg>
                <span className="text-[11.5px] leading-tight font-normal text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  Chrome
                </span>
              </div>

              {/* VS Code */}
              <div className="flex flex-col items-center gap-1 text-center">
                <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                  <path d="M25.8 4.5 31.5 7.3v21.4l-5.7 2.8-12.1-10.9-5.8 4.4-2.4-1.2V12.2l2.4-1.2 5.8 4.4L25.8 4.5Z" fill="#007acc" />
                  <path d="M25.8 4.5v27l5.7-2.8V7.3l-5.7-2.8Z" fill="#1f9cf0" />
                  <path d="M15.4 18 25.8 10.6v14.8L15.4 18Z" fill="#082f49" />
                </svg>
                <span className="text-[11.5px] leading-tight font-normal text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  VS Code
                </span>
              </div>

              {/* Windows 11 Fluent Folder */}
              <div className="flex flex-col items-center gap-1 text-center">
                <svg width="36" height="32" viewBox="0 0 36 32" fill="none" aria-hidden="true">
                  <path d="M2 7.5A3 3 0 0 1 5 4.5h8.2l2.6 2.8H31a3 3 0 0 1 3 3v16.2a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7.5Z" fill="#e5a00d" />
                  <rect x="2" y="10.2" width="32" height="19.3" rx="3" fill="#fbbf24" />
                  <rect x="2" y="10.2" width="32" height="2" fill="#fde68a" fillOpacity="0.65" />
                </svg>
                <span className="text-[11.5px] leading-tight font-normal text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  status-page
                </span>
              </div>
            </div>

            {/* Real Windows 11 Chrome Browser Window (Mica Dark + Windows caption buttons on right) */}
            <div className="absolute top-[20px] right-[18px] left-[108px] z-20 overflow-hidden rounded-[10px] border border-white/[0.2] bg-[#1f2024] shadow-[0_24px_60px_rgba(0,0,0,0.72)]">
              <div className="flex h-[34px] items-end justify-between bg-[#141518] pl-2">
                <div className="flex items-center gap-1">
                  <div className="flex h-[28px] items-center gap-2 rounded-t-[8px] bg-[#26282e] px-3 text-[11.5px] font-medium text-white">
                    <span className="size-2 rounded-full bg-emerald-400" />
                    <span>Acestes API Status</span>
                    <span className="ml-2 text-[10px] text-neutral-400">✕</span>
                  </div>
                  <span className="px-2 pb-1 text-[14px] text-neutral-400">+</span>
                </div>

                {/* Authentic Windows 11 Minimize / Maximize / Close buttons */}
                <div className="flex h-full items-center text-white/80">
                  <span className="grid h-full w-[38px] place-items-center text-[11px]">─</span>
                  <span className="grid h-full w-[38px] place-items-center text-[11px]">☐</span>
                  <span className="grid h-full w-[38px] place-items-center text-[11px]">✕</span>
                </div>
              </div>

              <div className="flex h-[34px] items-center gap-2 border-b border-white/[0.08] bg-[#26282e] px-2.5 text-[11.5px] text-neutral-300">
                <span className="text-neutral-400">←</span>
                <span className="text-neutral-600">→</span>
                <span className="text-neutral-400">↻</span>
                <div className="flex h-[24px] flex-1 items-center gap-1.5 rounded-full bg-[#17181c] px-3 text-[11px] text-neutral-300">
                  <Icon icon={LockIcon} size={11} strokeWidth={2} className="text-emerald-400" />
                  <span className={MONO}>localhost:5173</span>
                </div>
              </div>

              <div className="space-y-2 bg-[#0e0f14] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10.5px] font-medium text-violet-300">Acestes API Status</div>
                    <div className="text-[14.5px] font-semibold tracking-tight text-white">All systems operational</div>
                  </div>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 tabular-nums">
                    99.98%
                  </span>
                </div>
                <div className="space-y-1.5">
                  {SERVICES.slice(0, 3).map((s) => (
                    <div
                      key={s.name}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-1.5 text-[11.5px]"
                    >
                      <span className="flex items-center gap-2 text-neutral-100">
                        <span className="size-1.5 rounded-full bg-emerald-400" />
                        <span>{s.name}</span>
                      </span>
                      <span className={`text-emerald-400 tabular-nums ${MONO}`}>{s.latency}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Real Windows 11 Terminal Window (PowerShell, leaving open Bloom wallpaper below!) */}
            <div className="absolute top-[330px] right-[52px] left-[22px] z-20 overflow-hidden rounded-[10px] border border-white/[0.2] bg-[#0c0c0c]/95 shadow-[0_24px_60px_rgba(0,0,0,0.78)]">
              <div className="flex h-[32px] items-end justify-between bg-[#1b1b1f] pl-2">
                <div className="flex items-center gap-1">
                  <div className="flex h-[26px] items-center gap-2 rounded-t-[7px] bg-[#0c0c0c] px-3 text-[11px] font-medium text-neutral-100">
                    <span className="grid size-4 place-items-center rounded-[3px] bg-[#2563eb] text-[8.5px] font-bold text-white">
                      &gt;_
                    </span>
                    <span>Windows PowerShell</span>
                  </div>
                  <span className="px-2 pb-1 text-[13px] text-neutral-400">+</span>
                </div>
                <div className="flex h-full items-center text-white/80">
                  <span className="grid h-full w-[36px] place-items-center text-[10px]">─</span>
                  <span className="grid h-full w-[36px] place-items-center text-[10px]">☐</span>
                  <span className="grid h-full w-[36px] place-items-center text-[10px]">✕</span>
                </div>
              </div>
              <div className={`space-y-1.5 p-3.5 text-[11.5px] leading-relaxed ${MONO}`}>
                <p className="text-neutral-400">
                  <span className="text-sky-400">PS C:\Users\acestes\status-page&gt;</span>{" "}
                  <span className="text-white">npm run dev -- --host</span>
                </p>
                <p className="text-emerald-400">VITE v6.2.1 ready in 214 ms</p>
                <p className="text-neutral-300">
                  ➜ Local: <span className="text-sky-300">http://localhost:5173/</span>
                </p>
                <p className="text-neutral-500">[check] 5/5 API endpoints returned 200 OK</p>
              </div>
            </div>

            {/* Authentic Windows Arrow Cursor with live agent halo */}
            <span className="pointer-events-none absolute top-[186px] left-[242px] z-30" aria-hidden="true">
              <span className="absolute -top-2.5 -left-2.5 size-8 rounded-full bg-sky-400/25 ring-1 ring-sky-300/75" />
              <svg width="20" height="24" viewBox="0 0 11 14" className="relative drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                <path d="M1 1l8.5 7.2H5.3L3 12.6z" fill="#fff" stroke="#111" strokeWidth="1" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
        </div>

        {/* Always-Visible Authentic Windows 11 Frosted Dark Taskbar pinned to the bottom edge */}
        <div className="relative z-30 flex h-[34px] shrink-0 items-center justify-between border-t border-white/[0.12] bg-[#141926]/95 px-2.5">
          {/* Left-aligned Windows 11 Start, Search, File Explorer, Chrome, Terminal (100% visible left of iPhone) */}
          <div className="flex items-center gap-1.5">
            {/* Windows 11 Start Button */}
            <span className="grid size-6 place-items-center rounded-[5px] bg-white/[0.08]">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="6.4" height="6.4" rx="0.6" fill="#60c8ff" />
                <rect x="8.6" y="1" width="6.4" height="6.4" rx="0.6" fill="#38bdf8" />
                <rect x="1" y="8.6" width="6.4" height="6.4" rx="0.6" fill="#0ea5e9" />
                <rect x="8.6" y="8.6" width="6.4" height="6.4" rx="0.6" fill="#0284c7" />
              </svg>
            </span>

            {/* Windows 11 Search Pill */}
            <span className="flex h-[22px] w-[72px] items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-2 text-[9.5px] text-neutral-300">
              <Icon icon={Search01Icon} size={9.5} strokeWidth={2} className="shrink-0 text-neutral-300" />
              <span>Search</span>
            </span>

            {/* File Explorer */}
            <span className="relative grid size-6 place-items-center rounded-[5px] hover:bg-white/[0.06]">
              <svg width="14" height="12" viewBox="0 0 36 32" fill="none" aria-hidden="true">
                <path d="M2 7.5A3 3 0 0 1 5 4.5h8.2l2.6 2.8H31a3 3 0 0 1 3 3v16.2a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7.5Z" fill="#e5a00d" />
                <rect x="2" y="10.2" width="32" height="19.3" rx="3" fill="#fbbf24" />
              </svg>
            </span>

            {/* Chrome (active window pill) */}
            <span className="relative grid size-6 place-items-center rounded-[5px] bg-white/[0.1]">
              <svg width="14" height="14" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <circle cx="18" cy="18" r="15" fill="#ea4335" />
                <path d="M18 18 L33 18 A15 15 0 0 1 11 31.3 Z" fill="#fbbc05" />
                <path d="M18 18 L11 31.3 A15 15 0 0 1 5.5 9.8 Z" fill="#34a853" />
                <circle cx="18" cy="18" r="6.8" fill="#fff" />
                <circle cx="18" cy="18" r="5.2" fill="#1a73e8" />
              </svg>
              <span className="absolute bottom-[1px] h-[2px] w-3 rounded-full bg-[#38bdf8]" />
            </span>

            {/* Windows PowerShell Terminal */}
            <span className="relative grid size-6 place-items-center rounded-[5px] bg-white/[0.05]">
              <span className="grid size-3.5 place-items-center rounded-[3px] bg-[#2563eb] text-[7px] font-bold text-white">
                &gt;_
              </span>
              <span className="absolute bottom-[1px] h-[2px] w-1.5 rounded-full bg-neutral-400" />
            </span>
          </div>

          {/* Right System Tray */}
          <div className="flex items-center gap-1.5 text-right text-[8.5px] leading-tight text-neutral-300 tabular-nums">
            <span>ENG</span>
            <div>
              <div>16:14</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CloudAppMock({ frameClassName = "" }: { frameClassName?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [botId, setBotId] = useState<string>(BOTS[0].id);
  const [tab, setTab] = useState<WorkspaceTab>("desktop");
  const [sandboxOpen, setSandboxOpen] = useState(true);

  const activeBot = BOTS.find((b) => b.id === botId) ?? BOTS[0];

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSelectBot = (bot: CloudBot) => {
    setBotId(bot.id);
    setTab(bot.defaultTab);
  };

  return (
    <div className="relative md:pb-8 lg:pb-12">
      <div ref={host} className="w-full" style={{ height: H * scale }}>
        <div
          className={`relative flex origin-top-left flex-col overflow-hidden rounded-[12px] bg-black font-sans text-white ring-1 ring-white/[0.16] antialiased select-none ${frameClassName}`}
          style={{ width: W, height: H, transform: `scale(${scale})` }}
        >
        {/* Authentic macOS Safari Window Chrome */}
        <SafariChrome activeTitle={activeBot.name} />

        {/* Real Acestes Cloud Viewport (.app-ground) */}
        <div
          className="flex min-h-0 flex-1 flex-col gap-2 px-3 pt-1 pb-3"
          style={{ backgroundColor: "#000", backgroundImage: GROUND }}
        >
          {/* Real CloudTitleBar (h-10) */}
          <header className="flex h-10 shrink-0 items-center justify-between px-0.5">
            <div className="flex items-center gap-0.5">
              {[SidebarLeftIcon, ArrowLeft02Icon, ArrowRight02Icon].map((ic, i) => (
                <span key={i} className="grid size-8 place-items-center rounded-xl text-gray-400">
                  <Icon icon={ic} size={i === 0 ? 16 : 15} strokeWidth={1.75} />
                </span>
              ))}
              <span className="mx-1 h-4 w-px bg-white/[0.1]" />
              <span className="grid size-8 place-items-center rounded-xl text-gray-400">
                <Icon icon={Home01Icon} size={15} strokeWidth={1.75} />
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSandboxOpen(true);
                  setTab("desktop");
                }}
                className="flex h-7 items-center gap-2 rounded-lg border border-white/[0.08] px-2.5 text-xs font-medium text-gray-300 transition-colors hover:bg-[#141414]"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <span>Spaceyard</span>
                <span className="text-neutral-500 tabular-nums">1 preview</span>
              </button>

              <div className="flex h-7 items-center gap-1.5 rounded-lg pr-2.5 pl-1.5 text-xs font-medium text-gray-200">
                <span className="grid size-5 place-items-center rounded-md bg-white text-[10px] font-semibold text-black">
                  B
                </span>
                <span>Brad</span>
              </div>
            </div>
          </header>

          {/* Main Shell: Real 2-column CloudSidebar (on flat black ground) + Unified #0a0a0a Conversation & Workspace Card */}
          <div className="flex min-h-0 flex-1 gap-3">
            {/* Real CloudSidebar (mode="bots", NO card background, stands on .app-ground) */}
            <nav className="flex w-[258px] shrink-0 flex-row overflow-hidden">
              {/* Left 46px Icon Rail (exact Sidebar.jsx lines 916-1015) */}
              <div className="flex w-[46px] shrink-0 flex-col items-center border-r border-white/[0.08] pr-1.5">
                {/* Primary inventory (Hosts hidden on Cloud per cloud.css) */}
                <div className="flex flex-col items-center gap-1">
                  {[Layers01Icon, KanbanIcon, PlugSocketIcon, MoreHorizontalIcon].map((ic, i) => (
                    <span
                      key={i}
                      className="grid size-9 place-items-center rounded-xl text-neutral-400"
                    >
                      <Icon icon={ic} size={18} strokeWidth={1.65} />
                    </span>
                  ))}
                </div>

                <div className="my-2 w-5 border-t border-white/[0.08]" />

                {/* Secondary agent-scoped inventory */}
                <div className="flex flex-col items-center gap-1">
                  {[BrainIcon, File01Icon, SlidersHorizontalIcon].map((ic, i) => (
                    <span
                      key={i}
                      className="grid size-9 place-items-center rounded-xl text-neutral-400"
                    >
                      <Icon icon={ic} size={18} strokeWidth={1.65} />
                    </span>
                  ))}
                </div>

                <div className="min-h-2 flex-1" />

                {/* Vertical CloudSidebarFooter: Billing, Plan & Usage, Settings */}
                <div className="flex shrink-0 flex-col items-center gap-1 pt-2 pb-1">
                  <span className="grid size-8 place-items-center rounded-lg text-gray-400">
                    <Icon icon={CreditCardIcon} size={17} strokeWidth={1.75} />
                  </span>
                  <span className="grid size-8 place-items-center rounded-lg text-gray-400">
                    <UsageBarsGlyph />
                  </span>
                  <span className="grid size-8 place-items-center rounded-lg text-gray-400">
                    <Icon icon={Settings01Icon} size={17} strokeWidth={1.75} />
                  </span>
                </div>
              </div>

              {/* Right Bots Column (exact Sidebar.jsx lines 1019-1074) */}
              <div className="flex min-w-0 flex-1 flex-col pl-2">
                {/* ConversationsHeader in Bots mode: "Bots" + Plus + Search (mode switcher hidden in Cloud) */}
                <div className="mx-1 flex h-9 shrink-0 items-center gap-0.5">
                  <span className="flex-1 truncate px-1.5 text-[15px] leading-5 font-semibold tracking-[-0.015em] text-white">
                    Bots
                  </span>
                  <span className="grid size-7 place-items-center rounded-full text-gray-400">
                    <Icon icon={PlusSignIcon} size={15} strokeWidth={2} />
                  </span>
                  <span className="grid size-7 place-items-center rounded-full text-gray-400">
                    <Icon icon={Search01Icon} size={15} strokeWidth={2} />
                  </span>
                </div>

                {/* Real BotRow List */}
                <div
                  className="mt-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden pb-4"
                  style={{ WebkitMaskImage: LIST_FADE, maskImage: LIST_FADE }}
                >
                  {BOTS.map((bot) => {
                    const active = bot.id === activeBot.id;
                    return (
                      <button
                        key={bot.id}
                        type="button"
                        onClick={() => handleSelectBot(bot)}
                        className={`flex w-full items-center gap-2.5 rounded-[12px] px-2 py-2 text-left transition-colors ${
                          active ? "bg-[#141414]/85 text-white" : "text-gray-400 hover:bg-[#141414]/50 hover:text-gray-200"
                        }`}
                      >
                        <span className="flex shrink-0 items-center justify-center">
                          <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={34} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span
                              className={`truncate text-[13px] leading-[18px] font-semibold ${
                                active ? "text-white" : "text-gray-100"
                              }`}
                            >
                              {bot.name}
                            </span>
                            <span className="shrink-0 text-[11px] leading-4 text-neutral-500 tabular-nums">
                              {bot.time}
                            </span>
                          </span>
                          <span className="mt-0.5 flex min-w-0 items-center justify-between gap-1.5">
                            <span className="truncate text-[12px] leading-4 text-neutral-400">{bot.preview}</span>
                            {bot.finished && (
                              <span className="flex size-3 shrink-0 items-center justify-center">
                                <span className="size-2 rounded-full bg-blue-400" />
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </nav>

            {/* Unified #0a0a0a Main Panel: CloudConversationView + Docked CloudSandboxWorkspace */}
            <div
              className="relative flex min-w-0 flex-1 overflow-hidden rounded-[16px]"
              style={{ background: RAISED }}
            >
              {/* Left: Conversation Pane */}
              <div className="relative flex min-w-0 flex-1 flex-col">
                {/* Progressive blur veil under floating bot header */}
                <div className="app-chat-top-veil" aria-hidden="true">
                  <div className="app-chat-top-veil-blur app-chat-top-veil-blur-1" />
                  <div className="app-chat-top-veil-blur app-chat-top-veil-blur-2" />
                  <div className="app-chat-top-veil-scrim" />
                </div>

                {/* Floating top-center AgentMark + name pill (exact CloudConversationView.tsx lines 633-650) */}
                <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                  <span className="flex drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
                    <LiveFace shape={activeBot.shape} from={activeBot.from} to={activeBot.to} size={36} />
                  </span>
                  <span className="-mt-1 max-w-[11rem] truncate rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11.5px] leading-4 font-medium tracking-[-0.01em] text-white backdrop-blur-md">
                    {activeBot.name}
                  </span>
                </div>

                {/* Top-right exact CloudConversationView controls: :5173 pill + Sandbox pill + More (...) */}
                <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxOpen(true);
                      setTab("preview");
                    }}
                    className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                      sandboxOpen && tab === "preview"
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                        : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                    }`}
                  >
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span className="tabular-nums">:5173</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSandboxOpen((v) => !v)}
                    className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                      sandboxOpen
                        ? "border-violet-500/40 bg-violet-500/15 text-violet-300"
                        : "border-white/[0.08] bg-[#141414]/70 text-gray-200 hover:bg-[#141414]"
                    }`}
                  >
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span>Sandbox</span>
                  </button>

                  <span className="grid size-6 place-items-center rounded-lg bg-black/45 text-gray-400">
                    <Icon icon={MoreHorizontalIcon} size={15} strokeWidth={2} />
                  </span>
                </div>

                {/* Transcript (Bots mode: clean messaging bubbles, no tool steps) */}
                <div className="relative flex min-h-0 flex-1 flex-col">
                  <div className="app-chat-top-fade relative min-h-0 flex-1 overflow-hidden">
                    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3 px-4 pt-24 pb-3">
                      {activeBot.messages.map((msg, idx) =>
                        msg.role === "user" ? (
                          <div key={idx} className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[13px] leading-relaxed text-black">
                              {msg.content}
                            </div>
                          </div>
                        ) : (
                          <div key={idx} className="flex flex-col items-start">
                            <div className="max-w-[92%] rounded-[20px] rounded-bl-md bg-white/[0.055] px-3.5 py-2.5 text-[13px] leading-[1.65] text-gray-200">
                              {msg.content}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </div>

                {/* Exact Acestes Composer */}
                <div className="mx-auto w-full max-w-[560px] shrink-0 px-3 pt-1.5 pb-3">
                  <div className="w-full rounded-[20px] border border-white/[0.07] bg-white/[0.025] p-1">
                    <div className="flex items-center gap-2 px-2.5 pt-0.5 pb-1 leading-5">
                      <span
                        className={`shrink-0 rounded-md px-1.5 text-[11px] font-medium ${
                          activeBot.mode.loud
                            ? "bg-amber-500/10 text-amber-400"
                            : "bg-violet-500/10 text-violet-300"
                        }`}
                      >
                        {activeBot.mode.label}
                      </span>
                      <div className="ml-auto flex items-center gap-2">
                        <span className="flex h-5 shrink-0 items-center gap-1.5 px-1.5 text-[11px] leading-none font-medium tabular-nums">
                          <span className="text-neutral-500">Plan</span>
                          <span className="relative h-[3px] w-7 overflow-hidden rounded-full bg-white/[0.09]">
                            <span className="absolute inset-y-0 left-0 w-[16%] rounded-full bg-neutral-300/80" />
                          </span>
                          <span className="text-neutral-400">84%</span>
                        </span>
                      </div>
                    </div>

                    <div className="relative rounded-2xl border bg-white/[0.035]" style={{ borderColor: CONTROL }}>
                      <div className="min-h-[2.6rem] px-3.5 pt-2.5 pb-1 text-[13px] leading-relaxed text-gray-600">
                        Message {activeBot.name}...
                      </div>
                      <div className="flex items-center gap-1 px-2 pb-1.5">
                        <span
                          className={`flex h-7 items-center gap-0.5 rounded-xl pr-1 pl-1.5 ${
                            activeBot.mode.loud ? "text-amber-400" : "text-gray-600"
                          }`}
                        >
                          <Icon icon={Shield01Icon} size={14} strokeWidth={1.5} />
                          <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                        </span>
                        <span className="grid size-7 place-items-center rounded-full text-sm font-semibold text-gray-400">
                          /
                        </span>
                        <span className="grid size-7 place-items-center rounded-full text-sm font-semibold text-gray-400">
                          @
                        </span>
                        <span className="grid size-7 place-items-center rounded-full text-gray-400">
                          <Icon icon={Attachment01Icon} size={15} strokeWidth={2} />
                        </span>
                        <span className="grid size-7 place-items-center rounded-full text-gray-400">
                          <Icon icon={ImageAdd01Icon} size={15} strokeWidth={2} />
                        </span>

                        <div className="ml-auto flex items-center gap-1">
                          <span className="grid size-7 shrink-0 place-items-center text-gray-400">
                            <svg width="16" height="16" viewBox="0 0 16 16">
                              <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
                              <circle
                                cx="8"
                                cy="8"
                                r="7"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeDasharray={ringFill(24)}
                                transform="rotate(-90 8 8)"
                              />
                            </svg>
                          </span>
                          <span className="flex h-7 items-center gap-1 rounded-xl pr-1.5 pl-2 text-[11px] text-gray-400">
                            <BrandIcon
                              name={activeBot.model.brand}
                              size={13}
                              className={
                                activeBot.model.brand === "claude"
                                  ? "text-[#d97757]"
                                  : activeBot.model.brand === "gemini"
                                    ? "text-[#7aa7ff]"
                                    : "text-white"
                              }
                            />
                            <span className="font-medium text-gray-300">{activeBot.model.label}</span>
                            <span className="opacity-60">{activeBot.model.effort}</span>
                            <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                          </span>
                          <span className="grid size-7 place-items-center rounded-full text-gray-400">
                            <Icon icon={Mic01Icon} size={15} strokeWidth={2} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Docked CloudSandboxWorkspace inside the SAME #0a0a0a panel, separated by hairline */}
              {sandboxOpen && (
                <div className="flex w-[392px] shrink-0 flex-col border-l border-white/[0.06]" style={{ background: RAISED }}>
                  {/* Exact CloudSandboxWorkspace top mode bar (lines 1064-1140) */}
                  <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-white/[0.06] px-2">
                    <div
                      role="tablist"
                      aria-label="Sandbox workspace views"
                      className="inline-flex items-center rounded-xl bg-[#141414]/80 p-0.5"
                    >
                      {(
                        [
                          { id: "preview", label: "Preview", icon: Globe02Icon, badge: 1 },
                          { id: "files", label: "Files", icon: Folder01Icon, badge: 0 },
                          { id: "desktop", label: "Desktop", icon: ComputerIcon, badge: 0 },
                        ] as const
                      ).map((item) => {
                        const active = tab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setTab(item.id)}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                              active ? "bg-black text-white shadow-sm" : "text-neutral-400 hover:text-white"
                            }`}
                          >
                            <Icon icon={item.icon} size={13} strokeWidth={1.8} />
                            <span>{item.label}</span>
                            {item.badge > 0 && (
                              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500/20 px-1 text-[10px] font-semibold text-emerald-300 tabular-nums">
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="ml-auto flex items-center gap-1 text-neutral-400">
                      <span className="grid size-7 place-items-center rounded-lg">
                        <Icon icon={Maximize01Icon} size={13} strokeWidth={1.8} />
                      </span>
                      <button
                        type="button"
                        aria-label="Hide workspace drawer"
                        onClick={() => setSandboxOpen(false)}
                        className="grid size-7 place-items-center rounded-lg transition-colors hover:bg-[#141414] hover:text-white"
                      >
                        <Icon icon={Cancel01Icon} size={14} strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>

                  {/* Active workspace pane */}
                  <div className="min-h-0 flex-1">
                    {tab === "preview" && <PreviewPane />}
                    {tab === "files" && <FilesPane />}
                    {tab === "desktop" && <DesktopPane />}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Overlapping iPhone 18 Pro showing mobile Safari on cloud.tryacestes.com */}
      <div className="pointer-events-auto absolute -right-2 bottom-0 z-20 hidden w-[224px] md:block lg:-right-8 lg:w-[256px] xl:-right-12 xl:w-[276px]">
        <CloudPhoneMock bot={activeBot} />
      </div>
    </div>
  );
}
