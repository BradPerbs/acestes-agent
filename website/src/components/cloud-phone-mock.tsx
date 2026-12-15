"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft02Icon,
  ArrowRight02Icon,
  CommandLineIcon,
  ComputerIcon,
  Globe02Icon,
  LockIcon,
  Mic01Icon,
  RefreshIcon,
  SidebarLeftIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { BrandIcon, Icon } from "./icon";
import { StillFace } from "./still-face";

export type PhoneBotData = {
  name: string;
  shape: ShapeId;
  from: string;
  to: string;
  userPrompt: string;
  stepLabel: string;
  stepDetail: string;
  reply: ReactNode;
  modelBrand: "claude" | "grok" | "gemini";
  modelLabel: string;
};

const DEFAULT_BOT: PhoneBotData = {
  name: "App Builder",
  shape: "squircle",
  from: "#7C3AED",
  to: "#C084FC",
  userPrompt: "Build a live status page for our API and share the preview URL.",
  stepLabel: "Expose port",
  stepDetail: "5173 -> 5173-sbx-4f2a.spaceyard.dev",
  reply: (
    <>
      <strong className="font-semibold text-white">Live on port 5173.</strong> All 5 endpoints are healthy and updating
      every 30s. Tap <strong className="font-medium text-white">Preview</strong> above to view it right here.
    </>
  ),
  modelBrand: "claude",
  modelLabel: "Opus 5.5",
};

const MOBILE_SERVICES = [
  { name: "API Gateway", latency: "18 ms" },
  { name: "Spaceyard VMs", latency: "42 ms" },
  { name: "Telegram Relay", latency: "24 ms" },
  { name: "Model Router", latency: "31 ms" },
];

const IOS_SANS = "font-[-apple-system,BlinkMacSystemFont,'SF_Pro_Text',var(--font-sans)]";
const MONO = "font-[family-name:var(--font-app-mono)]";

/**
 * Interactive iPhone 18 Pro hardware mockup running Acestes Cloud inside iOS
 * Safari (cloud.tryacestes.com). Designed to sit over the bottom-right edge of
 * a desktop app/browser screen so visitors immediately see mobile browser support.
 */
export function CloudPhoneMock({
  bot = DEFAULT_BOT,
  className = "",
}: {
  bot?: PhoneBotData;
  className?: string;
}) {
  const [phoneTab, setPhoneTab] = useState<"chat" | "preview">("chat");

  const brandTint =
    bot.modelBrand === "claude"
      ? "text-[#d97757]"
      : bot.modelBrand === "gemini"
        ? "text-[#7aa7ff]"
        : "text-white";

  return (
    <div
      aria-label="Acestes Cloud running in Safari on iPhone 18 Pro"
      className={`relative select-none ${IOS_SANS} ${className}`}
    >
      {/* Side hardware buttons (left: Action + Volume Up/Down) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[15%] -left-[2.5px] h-[18px] w-[2.5px] rounded-l-sm bg-gradient-to-b from-white/35 via-neutral-500/70 to-white/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[22%] -left-[2.5px] h-[34px] w-[2.5px] rounded-l-sm bg-gradient-to-b from-white/35 via-neutral-500/70 to-white/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[31%] -left-[2.5px] h-[34px] w-[2.5px] rounded-l-sm bg-gradient-to-b from-white/35 via-neutral-500/70 to-white/20"
      />
      {/* Side hardware buttons (right: Power + Camera Control) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[24%] -right-[2.5px] h-[48px] w-[2.5px] rounded-r-sm bg-gradient-to-b from-white/35 via-neutral-500/70 to-white/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[62%] -right-[2px] h-[32px] w-[2px] rounded-r-sm bg-white/20"
      />

      {/* iPhone 18 Pro Black Titanium Frame */}
      <div
        className="relative rounded-[40px] p-[5.5px] shadow-[0_32px_80px_-14px_rgba(0,0,0,0.95),0_12px_30px_-8px_rgba(0,0,0,0.75),0_0_60px_-18px_rgba(124,58,237,0.45)]"
        style={{
          background:
            "linear-gradient(145deg, #4b4b52 0%, #242429 22%, #131316 54%, #2a2a30 82%, #4a4a52 100%)",
        }}
      >
        {/* Ultra-thin titanium inner lip */}
        <div className="relative overflow-hidden rounded-[35px] bg-[#050507] ring-1 ring-inset ring-white/[0.12]">
          {/* Subtle glass edge sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 rounded-[35px]"
            style={{
              background:
                "linear-gradient(125deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.015) 26%, transparent 45%)",
            }}
          />

          {/* Screen Content (19.5:9 tall proportions) */}
          <div className="relative flex aspect-[9/19.2] w-full flex-col bg-[#060608] text-white">
            {/* iOS Status Bar + Compact iPhone 18 Pro Dynamic Island */}
            <div className="relative flex h-[34px] shrink-0 items-center justify-between px-5 pt-1 text-[10.5px] font-semibold tracking-tight text-white/95">
              <span className="tabular-nums">9:41</span>

              {/* Sleeker iPhone 18 Pro Dynamic Island pill */}
              <div
                aria-hidden="true"
                className="absolute top-[7px] left-1/2 flex h-[17px] w-[62px] -translate-x-1/2 items-center justify-end rounded-full bg-black px-2 ring-1 ring-white/[0.08]"
              >
                <span className="size-[6px] rounded-full bg-[#131a2c] ring-1 ring-blue-400/25" />
              </div>

              {/* Signal + 5G + Battery */}
              <div className="flex items-center gap-1.5">
                <span className="flex items-end gap-[1.5px]" aria-hidden="true">
                  <span className="h-[4px] w-[2px] rounded-[0.5px] bg-white" />
                  <span className="h-[6px] w-[2px] rounded-[0.5px] bg-white" />
                  <span className="h-[8px] w-[2px] rounded-[0.5px] bg-white" />
                  <span className="h-[10px] w-[2px] rounded-[0.5px] bg-white/85" />
                </span>
                <span className="text-[9px] font-semibold tracking-tight text-white/90">5G</span>
                <span
                  aria-hidden="true"
                  className="relative inline-flex h-[9px] w-[17px] items-center rounded-[2.5px] border border-white/45 p-[1px]"
                >
                  <span className="h-full w-[82%] rounded-[1px] bg-white" />
                  <span className="absolute -right-[2.5px] h-[3.5px] w-[1.5px] rounded-r-sm bg-white/45" />
                </span>
              </div>
            </div>

            {/* Acestes Cloud Mobile Header */}
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0a0a0d] px-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-lg text-neutral-400">
                  <Icon icon={SidebarLeftIcon} size={13} strokeWidth={1.8} />
                </span>
                <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={18} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-[11px] font-semibold text-white">{bot.name}</span>
                    <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
                  </div>
                </div>
              </div>

              {/* Interactive Chat / Preview toggle */}
              <div
                role="tablist"
                aria-label="Mobile view"
                className="inline-flex shrink-0 items-center rounded-lg bg-white/[0.06] p-0.5 text-[9.5px] font-medium"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={phoneTab === "chat"}
                  onClick={() => setPhoneTab("chat")}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    phoneTab === "chat" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={phoneTab === "preview"}
                  onClick={() => setPhoneTab("preview")}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    phoneTab === "preview" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {/* Main Mobile Viewport */}
            {phoneTab === "chat" ? (
              <div className="flex min-h-0 flex-1 flex-col bg-[#070709]">
                <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden px-2.5 pt-3 pb-2">
                  {/* Bot identity strip + date pill */}
                  <div className="flex flex-col items-center pt-1 text-center">
                    <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={30} />
                    <span className="mt-1.5 text-[11.5px] font-semibold tracking-tight text-white">{bot.name}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] text-neutral-400">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      <span>Cloud VM online · 24/7</span>
                    </span>
                    <span className="mt-2 rounded-full bg-white/[0.05] px-2 py-0.5 text-[8.5px] font-medium text-neutral-500">
                      Today · 16:14
                    </span>
                  </div>

                  {/* Conversation bubbles */}
                  <div className="flex flex-col gap-2">
                    {/* User message */}
                    <div className="flex justify-end">
                      <div className="max-w-[88%] rounded-[14px] rounded-br-[4px] bg-white px-2.5 py-1.5 text-[10px] leading-[1.45] text-black">
                        {bot.userPrompt}
                      </div>
                    </div>

                    {/* Compact tool steps */}
                    <div className="space-y-1 pl-0.5">
                      <div className="flex items-center gap-1.5 text-[9.5px] text-neutral-400">
                        <Icon icon={ComputerIcon} size={11} strokeWidth={1.8} className="shrink-0 text-emerald-400" />
                        <span className="font-medium text-neutral-300">Spaceyard VM</span>
                        <span className="truncate text-neutral-500">ready</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[9.5px] text-neutral-400">
                        <Icon icon={CommandLineIcon} size={11} strokeWidth={1.8} className="shrink-0 text-violet-400" />
                        <span className="shrink-0 font-medium text-neutral-300">{bot.stepLabel}</span>
                        <span className={`truncate text-neutral-500 ${MONO}`}>{bot.stepDetail}</span>
                      </div>
                    </div>

                    {/* Assistant reply bubble */}
                    <div className="rounded-[14px] rounded-bl-[4px] bg-white/[0.06] px-2.5 py-2 text-[10px] leading-[1.5] text-neutral-200">
                      {bot.reply}
                    </div>

                    {/* Tappable live preview pill */}
                    <button
                      type="button"
                      onClick={() => setPhoneTab("preview")}
                      className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 py-1.5 text-left transition-colors hover:bg-emerald-500/[0.14]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
                        <span className={`truncate text-[9.5px] font-medium text-emerald-200 ${MONO}`}>
                          5173-sbx-4f2a.spaceyard.dev
                        </span>
                      </div>
                      <span className="shrink-0 text-[9px] font-semibold text-emerald-300">Open</span>
                    </button>
                  </div>
                </div>

                {/* Compact Mobile Composer */}
                <div className="shrink-0 px-2 pb-2">
                  <div className="rounded-[14px] border border-white/[0.08] bg-white/[0.035] px-2.5 py-1.5">
                    <div className="text-[10px] text-neutral-500">Message {bot.name}...</div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-medium text-neutral-300">
                        <BrandIcon name={bot.modelBrand} size={10} className={brandTint} />
                        <span>{bot.modelLabel}</span>
                      </span>
                      <span className="grid size-5 place-items-center rounded-full bg-white text-black">
                        <Icon icon={Mic01Icon} size={10} strokeWidth={2.2} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Interactive Mobile Live Preview pane */
              <div className="flex min-h-0 flex-1 flex-col bg-[#08080b] p-2.5">
                <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[9px] text-neutral-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Icon icon={Globe02Icon} size={10} strokeWidth={1.8} className="text-emerald-400" />
                    <span className={`truncate ${MONO}`}>:5173 live preview</span>
                  </span>
                  <span className="rounded bg-emerald-500/15 px-1 py-px text-[8.5px] font-medium text-emerald-300">
                    200 OK
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="grid size-4 place-items-center rounded-full bg-emerald-500/20 text-emerald-300">
                    <Icon icon={Tick02Icon} size={9} strokeWidth={2.5} />
                  </span>
                  <span className="text-[11px] font-semibold text-white">All systems operational</span>
                </div>

                <div className="mt-2 space-y-1.5">
                  {MOBILE_SERVICES.map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] px-2 py-1.5 text-[9.5px]"
                    >
                      <span className="flex items-center gap-1.5 text-neutral-200">
                        <span className="size-1.5 rounded-full bg-emerald-400" />
                        <span>{svc.name}</span>
                      </span>
                      <span className={`text-[9px] text-neutral-400 tabular-nums ${MONO}`}>{svc.latency}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPhoneTab("chat")}
                  className="mt-auto w-full rounded-xl border border-white/[0.08] bg-white/[0.05] py-1.5 text-[10px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.1]"
                >
                  Back to chat
                </button>
              </div>
            )}

            {/* Authentic iOS Safari Bottom Address Bar */}
            <div className="shrink-0 border-t border-white/[0.08] bg-[#141418]/95 px-2.5 pt-1.5 pb-1.5 backdrop-blur-md">
              <div className="flex h-[26px] items-center justify-between rounded-[11px] bg-white/[0.09] px-2.5 text-[10px] text-white/90">
                <span className="text-[9.5px] font-medium text-white/55">AA</span>
                <span className="flex items-center gap-1 truncate font-medium tracking-[-0.01em]">
                  <Icon icon={LockIcon} size={9} strokeWidth={2.2} className="shrink-0 text-white/60" />
                  <span className="truncate">cloud.tryacestes.com</span>
                </span>
                <Icon icon={RefreshIcon} size={10} strokeWidth={2} className="shrink-0 text-white/60" />
              </div>

              <div className="mt-1.5 flex items-center justify-between px-3 text-white/55">
                <Icon icon={ArrowLeft02Icon} size={12} strokeWidth={1.8} />
                <Icon icon={ArrowRight02Icon} size={12} strokeWidth={1.8} className="opacity-35" />
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 2.2V10M8 2.2L5.3 4.9M8 2.2L10.7 4.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4.2 6.8H3.4C2.74 6.8 2.2 7.34 2.2 8V12.6C2.2 13.26 2.74 13.8 3.4 13.8H12.6C13.26 13.8 13.8 13.26 13.8 12.6V8C13.8 7.34 13.26 6.8 12.6 6.8H11.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <span className="grid size-3.5 place-items-center rounded-[3px] border border-white/50 text-[7.5px] font-semibold">
                  2
                </span>
              </div>

              {/* iOS Home Indicator */}
              <div className="mt-1.5 flex justify-center">
                <span aria-hidden="true" className="h-[3.5px] w-[78px] rounded-full bg-white/80" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
