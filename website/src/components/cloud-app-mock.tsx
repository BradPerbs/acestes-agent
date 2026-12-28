"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  ArrowUp01Icon,
  BrainIcon,
  Cancel01Icon,
  Copy01Icon,
  CreditCardIcon,
  EyeIcon,
  File01Icon,
  FileAddIcon,
  FlashIcon,
  Folder01Icon,
  FolderAddIcon,
  FolderUnlockedIcon,
  Home01Icon,
  KanbanIcon,
  Layers01Icon,
  LinkSquare02Icon,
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
  Upload01Icon,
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

const RAISED = "#1c1c1e";
const CONTROL = "#27272a";
const HOVER = "#323236";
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

type BotRoutine = {
  name: string;
  schedule: string;
  active: boolean;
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
  routines: BotRoutine[];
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
            Done. Added region latency badges and left the dev server running on your cloud computer so the preview
            stays up anytime you open it.
          </>
        ),
      },
    ],
    model: { brand: "claude", label: "Opus 5.6", effort: "High" },
    defaultTab: "desktop",
    routines: [
      { name: "Morning health check", schedule: "Every day at 8:00 AM", active: true },
      { name: "Latency & SSL audit", schedule: "Weekdays at 6:00 PM", active: true },
      { name: "Weekly dependency check", schedule: "Paused", active: false },
    ],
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
    routines: [
      { name: "Disk & memory sweep", schedule: "Every 5 minutes", active: true },
      { name: "Log rotation check", schedule: "Every day at 3:00 AM", active: true },
      { name: "Weekly backup verify", schedule: "Paused", active: false },
    ],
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
    model: { brand: "gemini", label: "Gemini Helium", effort: "Medium" },
    defaultTab: "files",
    routines: [
      { name: "Morning briefing", schedule: "Weekdays at 8:00 AM", active: true },
      { name: "Inbox cleanup", schedule: "Weekdays at 6:00 PM", active: true },
      { name: "Weekly team update", schedule: "Paused", active: false },
    ],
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
    model: { brand: "claude", label: "Sonnet 5.6", effort: "High" },
    defaultTab: "desktop",
    routines: [
      { name: "Deploy status ping", schedule: "Every hour", active: true },
      { name: "Nightly summary", schedule: "Every day at 9:00 PM", active: true },
    ],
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
    routines: [
      { name: "Pricing page watch", schedule: "Mondays at 9:00 AM", active: true },
      { name: "Changelog digest", schedule: "Fridays at 5:00 PM", active: true },
    ],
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
    model: { brand: "claude", label: "Sonnet 5.6", effort: "Medium" },
    defaultTab: "files",
    routines: [
      { name: "Release draft check", schedule: "Fridays at 4:00 PM", active: true },
      { name: "Docs link audit", schedule: "Paused", active: false },
    ],
  },
];

const SERVICES = [
  { name: "API Gateway", region: "eu-west", latency: "18 ms", uptime: "99.99%" },
  { name: "Cloud Computers", region: "eu-central", latency: "42 ms", uptime: "99.98%" },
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
    <div className="flex h-full flex-col">
      {/* Borderless port pills row */}
      <div className="flex shrink-0 items-center gap-1.5 px-3 py-1.5">
        <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#323236] pr-2.5 pl-2.5 text-xs font-medium text-white tabular-nums">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          :5173
        </span>
        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-[#1c1c1e]/70 px-2.5 text-[11px] font-medium text-gray-300">
          <Icon icon={PlusSignIcon} size={11} strokeWidth={2} />
          Port
        </span>
        <span className="ml-auto grid size-7 place-items-center rounded-full text-gray-400">
          <Icon icon={RefreshIcon} size={13} strokeWidth={1.8} />
        </span>
      </div>

      {/* Browser address & quick actions bar */}
      <div className="flex shrink-0 items-center gap-1.5 px-3 pt-0.5 pb-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
          <Icon icon={RefreshIcon} size={13} strokeWidth={1.8} />
        </span>
        <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-[#1c1c1e]/85 px-3 text-[11px] text-gray-300">
          <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className={`truncate ${MONO}`}>5173-app.tryacestes.dev</span>
        </div>
        <span className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
          <Icon icon={Copy01Icon} size={13} strokeWidth={1.8} />
        </span>
        <span className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
          <Icon icon={LinkSquare02Icon} size={13} strokeWidth={1.8} />
        </span>
      </div>

      {/* Rendered live web app inside the inset Preview card */}
      <div className="mx-2.5 mb-2.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#1c1c1e] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-violet-300">Acestes API Status</p>
            <h4 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-white">
              All systems operational
            </h4>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 tabular-nums">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            99.98%
          </span>
        </div>

        <div className="mt-3.5 flex-1 space-y-2">
          {SERVICES.map((svc, idx) => (
            <div key={svc.name} className="rounded-xl bg-[#27272a]/80 px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  <span className="font-medium text-white">{svc.name}</span>
                  <span className={`text-[10px] text-neutral-400 ${MONO}`}>{svc.region}</span>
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

        <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-neutral-400 tabular-nums">
          <span>Auto-refreshing every 30s</span>
          <span className={MONO}>Updated 2s ago</span>
        </div>
      </div>
    </div>
  );
}

function FilesPane() {
  return (
    <div className="flex h-full flex-col">
      {/* Breadcrumbs + circular icon toolbar */}
      <div className="flex shrink-0 items-center gap-1 px-3 py-1.5 text-xs text-gray-400">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 truncate">
          <span className="rounded-full px-1.5 py-0.5 text-neutral-400">/</span>
          <span className="rounded-full px-1.5 py-0.5 text-neutral-400">workspace</span>
          <span className="text-neutral-600">/</span>
          <span className="rounded-full px-1.5 py-0.5 font-semibold text-white">status-page</span>
        </div>
        {[FileAddIcon, FolderAddIcon, Upload01Icon, RefreshIcon].map((ic, i) => (
          <span key={i} className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
            <Icon icon={ic} size={13} strokeWidth={1.8} />
          </span>
        ))}
      </div>

      {/* Borderless rounded file rows */}
      <div className="space-y-0.5 px-2 pb-2">
        {SANDBOX_FILES.map((f) => (
          <div
            key={f.name}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs ${
              f.active ? "bg-[#1c1c1e]/80 text-white" : "text-neutral-300"
            }`}
          >
            <Icon
              icon={f.kind === "dir" ? Folder01Icon : File01Icon}
              size={14}
              strokeWidth={1.8}
              className={f.kind === "dir" ? "text-amber-400" : f.active ? "text-violet-300" : "text-violet-400/75"}
            />
            <span className="flex-1 truncate font-medium">{f.name}</span>
            {f.size && <span className={`text-[11px] text-neutral-500 tabular-nums ${MONO}`}>{f.size}</span>}
          </div>
        ))}
      </div>

      {/* Inset borderless code viewer */}
      <div className="mx-2.5 mb-2.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#1c1c1e]">
        <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1.5 text-[11px] text-neutral-400">
          <span className={MONO}>src/App.tsx</span>
          <span className="text-emerald-400">Saved</span>
        </div>
        <pre className={`flex-1 overflow-hidden px-3.5 pb-3 text-[11px] leading-[1.65] text-neutral-300 ${MONO}`}>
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
  );
}

function ComputerPane({ bot }: { bot: CloudBot }) {
  return (
    <div className="flex h-full flex-col overflow-hidden px-3.5 pt-0.5 pb-5">
      {/* Borderless rounded 16:9 live computer screen card */}
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-2xl bg-neutral-950 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.4)]">
        <img
          src="/cloud-win11-terminal.webp"
          alt="Windows 11 Pro cloud computer running Windows Terminal inside Acestes Cloud"
          width={626}
          height={352}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover object-center"
        />
      </div>

      {/* Centered quiet screen caption */}
      <p className="mt-2.5 text-center text-[12.5px] text-neutral-400">
        {bot.name}&apos;s screen
      </p>

      {/* Borderless matte routine cards underneath */}
      <div className="mt-5 min-h-0 flex-1">
        <div className="mb-2.5 px-1 text-[12px] font-medium text-neutral-400">Routines</div>
        <div className="space-y-1.5">
          {bot.routines.map((routine) => (
            <div
              key={routine.name}
              className="flex items-start gap-3 rounded-2xl bg-[#1c1c1e]/70 px-3 py-2.5"
            >
              <span
                className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full ${
                  routine.active
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-[#323236] text-neutral-400"
                }`}
              >
                {routine.active ? (
                  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" />
                    <path d="M8 4.8v3.3l2.2 1.3" />
                  </svg>
                ) : (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <line x1="6" y1="4" x2="6" y2="12" />
                    <line x1="10" y1="4" x2="10" y2="12" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-snug font-medium text-neutral-100">
                  {routine.name}
                </span>
                <span className="mt-0.5 block truncate text-[12px] leading-snug text-neutral-400">
                  {routine.schedule}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CloudAppMock({
  frameClassName = "",
  showPhone = true,
  phoneClassName = "pointer-events-auto absolute -right-2 bottom-0 z-20 hidden w-[224px] md:block lg:-right-8 lg:w-[256px] xl:-right-12 xl:w-[276px]",
  wrapperClassName = "relative md:pb-8 lg:pb-12",
  children,
}: {
  frameClassName?: string;
  showPhone?: boolean;
  phoneClassName?: string;
  wrapperClassName?: string;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [botId, setBotId] = useState<string>(BOTS[0].id);
  const [tab, setTab] = useState<WorkspaceTab>("desktop");
  const [sandboxOpen, setSandboxOpen] = useState(true);

  const activeBot = BOTS.find((b) => b.id === botId) ?? BOTS[0];

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      if (w > 0) el.style.setProperty("--mock-scale", String(Math.min(1, w / W)));
    };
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
    <div className={wrapperClassName}>
      <div
        ref={host}
        className={`mock-stage relative w-full rounded-[12px] ${frameClassName}`}
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <div
          className="mock-scale-1200 absolute top-0 left-0 flex origin-top-left flex-col overflow-hidden rounded-[12px] bg-[#131315] font-sans text-white ring-1 ring-white/[0.16] antialiased select-none"
          style={{ width: W, height: H }}
        >
        {/* Authentic macOS Safari Window Chrome */}
        <SafariChrome activeTitle={activeBot.name} />

        {/* Real Acestes Cloud Viewport (clean matte .app-ground) */}
        <div
          className="flex min-h-0 flex-1 flex-col gap-2 bg-[#131315] px-3 pt-1 pb-3"
        >
          {/* Real CloudTitleBar (h-10): circular nav buttons on left, matte account pill on right */}
          <header className="flex h-10 shrink-0 items-center justify-between px-0.5">
            <div className="flex items-center gap-0.5">
              {[SidebarLeftIcon, ArrowLeft02Icon, ArrowRight02Icon].map((ic, i) => (
                <span key={i} className="grid size-8 place-items-center rounded-full text-gray-400">
                  <Icon icon={ic} size={i === 0 ? 16 : 15} strokeWidth={1.75} />
                </span>
              ))}
              <span className="mx-1 h-4 w-px bg-white/[0.1]" />
              <span className="grid size-8 place-items-center rounded-full text-gray-400">
                <Icon icon={Home01Icon} size={15} strokeWidth={1.75} />
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div
                className="flex h-8 items-center gap-2 rounded-full pr-3 pl-1.5 text-xs font-medium text-gray-100"
                style={{ background: "rgb(39 39 42 / 0.8)" }}
              >
                <span className="grid size-5 place-items-center rounded-full bg-white text-[10px] font-semibold text-black">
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
                          active ? "bg-[#27272a]/85 text-white" : "text-gray-400 hover:bg-[#27272a]/50 hover:text-gray-200"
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
                            <span className="shrink-0 text-[11px] leading-4 text-neutral-400 tabular-nums">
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

            {/* Unified #0a0a0a Main Panel: CloudConversationView + Inset Borderless CloudSandboxWorkspace */}
            <div
              className="relative flex min-w-0 flex-1 overflow-hidden rounded-[18px]"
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

                {/* Floating top-center AgentMark + name pill (exact CloudConversationView.tsx) */}
                <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                  <span className="flex">
                    <LiveFace shape={activeBot.shape} from={activeBot.from} to={activeBot.to} size={38} />
                  </span>
                  <span className="-mt-1 max-w-[11rem] truncate rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[12px] leading-4 font-medium tracking-[-0.01em] text-white">
                    {activeBot.name}
                  </span>
                </div>

                {/* Top-right exact borderless CloudConversationView controls: :5173 pill + Computer pill + circular More (...) */}
                <div className="absolute top-2.5 right-3 z-20 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxOpen(true);
                      setTab("preview");
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                      sandboxOpen && tab === "preview"
                        ? "bg-[#3f3f44] text-white"
                        : "bg-[#27272a]/85 text-gray-200 hover:bg-[#323236] hover:text-white"
                    }`}
                  >
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span className="tabular-nums">:5173</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSandboxOpen((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                      sandboxOpen
                        ? "bg-[#3f3f44] text-white"
                        : "bg-[#27272a]/85 text-gray-200 hover:bg-[#323236] hover:text-white"
                    }`}
                  >
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span>Computer</span>
                  </button>

                  <span className="grid size-8 place-items-center rounded-full bg-[#27272a]/85 text-gray-300">
                    <Icon icon={MoreHorizontalIcon} size={17} strokeWidth={2} />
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

                {/* Exact Acestes Cloud Unified Borderless Matte Composer */}
                <div className="mx-auto w-full max-w-[560px] shrink-0 px-3 pt-1.5 pb-3">
                  <div
                    className="relative w-full rounded-[26px]"
                    style={{ background: "rgb(39 39 42 / 0.85)" }}
                  >
                    <div className="min-h-[3.25rem] px-5 pt-4 pb-2 text-[15px] leading-relaxed text-neutral-500">
                      Message {activeBot.name}...
                    </div>
                    <div className="flex items-center gap-2 px-3.5 pt-1 pb-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-full text-gray-300"
                        style={{ background: "rgb(50 50 54 / 0.75)" }}
                      >
                        <Icon icon={PlusSignIcon} size={18} strokeWidth={1.9} />
                      </span>
                      <span
                        className={`flex h-9 shrink-0 items-center gap-1 rounded-full pr-2 pl-2.5 ${
                          activeBot.mode.loud ? "bg-amber-500/15 text-amber-400" : "text-gray-300"
                        }`}
                        style={activeBot.mode.loud ? undefined : { background: "rgb(50 50 54 / 0.75)" }}
                      >
                        <Icon
                          icon={
                            activeBot.mode.label === "Yolo Mode"
                              ? FlashIcon
                              : activeBot.mode.label === "Full Access"
                                ? FolderUnlockedIcon
                                : Shield01Icon
                          }
                          size={15}
                          strokeWidth={1.85}
                        />
                        <Icon icon={ArrowDown01Icon} size={12} strokeWidth={2} className="opacity-65" />
                      </span>

                      <div className="ml-auto flex items-center gap-2">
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
                        <span
                          className="flex h-9 items-center gap-1.5 rounded-full pr-2.5 pl-3 text-[12.5px] text-gray-200"
                          style={{ background: "rgb(50 50 54 / 0.75)" }}
                        >
                          <BrandIcon
                            name={activeBot.model.brand}
                            size={14}
                            className={
                              activeBot.model.brand === "claude"
                                ? "text-[#d97757]"
                                : activeBot.model.brand === "gemini"
                                  ? "text-[#7aa7ff]"
                                  : "text-white"
                            }
                          />
                          <span className="font-medium text-gray-200">{activeBot.model.label}</span>
                          <span className="opacity-60">{activeBot.model.effort}</span>
                          <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                        </span>
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-full text-gray-300"
                          style={{ background: "rgb(50 50 54 / 0.75)" }}
                        >
                          <Icon icon={Mic01Icon} size={16} strokeWidth={1.9} />
                        </span>
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-full text-neutral-500"
                          style={{ background: "rgb(50 50 54 / 0.7)" }}
                        >
                          <Icon icon={ArrowUp01Icon} size={17} strokeWidth={2.4} />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Subtle borderless plan usage line underneath composer */}
                  <div className="mt-2 flex items-center justify-end gap-2.5 px-3">
                    <span className="flex h-5 shrink-0 items-center gap-1.5 px-1.5 text-[11px] leading-none font-medium tabular-nums">
                      <span className="text-neutral-400">Plan</span>
                      <span className="relative h-[3px] w-7 overflow-hidden rounded-full bg-white/[0.09]">
                        <span className="absolute inset-y-0 left-0 w-[16%] rounded-full bg-neutral-300/80" />
                      </span>
                      <span className="text-neutral-400">84%</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Inset Borderless Matte Computer Drawer inside the #0a0a0a panel */}
              {sandboxOpen && (
                <div className="w-[368px] shrink-0 p-2.5 pl-1.5">
                  <div
                    className="flex h-full flex-col overflow-hidden rounded-[22px]"
                    style={{ background: "rgb(39 39 42 / 0.75)" }}
                  >
                    {/* Single minimal borderless header with pill tablist */}
                    <div className="flex h-12 shrink-0 items-center gap-1.5 px-3">
                      <div
                        role="tablist"
                        aria-label="Computer workspace views"
                        className="inline-flex shrink-0 items-center rounded-full bg-[#1c1c1e]/80 p-0.5"
                      >
                        {(
                          [
                            { id: "desktop", label: "Computer", badge: 0 },
                            { id: "files", label: "Files", badge: 0 },
                            { id: "preview", label: "Preview", badge: 1 },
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
                              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] transition-colors ${
                                active
                                  ? "bg-[#323236] font-medium text-white"
                                  : "font-normal text-neutral-400 hover:text-white"
                              }`}
                            >
                              <span>{item.label}</span>
                              {item.badge > 0 && <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="ml-auto flex items-center gap-0.5 text-neutral-400">
                        {tab === "desktop" && (
                          <>
                            <span className="grid size-7 place-items-center rounded-full">
                              <Icon icon={EyeIcon} size={13} strokeWidth={1.8} />
                            </span>
                            <span className="grid size-7 place-items-center rounded-full">
                              <Icon icon={RefreshIcon} size={13} strokeWidth={1.8} />
                            </span>
                          </>
                        )}
                        <span className="grid size-7 place-items-center rounded-full">
                          <Icon icon={Maximize01Icon} size={13} strokeWidth={1.8} />
                        </span>
                        <button
                          type="button"
                          aria-label="Hide computer drawer"
                          onClick={() => setSandboxOpen(false)}
                          className="grid size-7 place-items-center rounded-full transition-colors hover:bg-[#323236] hover:text-white"
                        >
                          <Icon icon={Cancel01Icon} size={14} strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>

                    {/* Active workspace pane */}
                    <div className="min-h-0 flex-1">
                      {tab === "preview" && <PreviewPane />}
                      {tab === "files" && <FilesPane />}
                      {tab === "desktop" && <ComputerPane bot={activeBot} />}
                    </div>
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Optional extra layered slot (e.g. Desktop App in homepage 3-platform composition) */}
      {children}

      {/* Overlapping iPhone 18 Pro showing mobile Safari on cloud.tryacestes.com */}
      {showPhone && (
        <div className={phoneClassName}>
          <CloudPhoneMock bot={activeBot} />
        </div>
      )}
    </div>
  );
}
