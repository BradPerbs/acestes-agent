"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Attachment01Icon,
  Cancel01Icon,
  ComputerIcon,
  Folder01Icon,
  Globe02Icon,
  Home01Icon,
  ImageAdd01Icon,
  Mic01Icon,
  MoreHorizontalIcon,
  Shield01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import type { ShapeId } from "@/lib/face/renderer";
import { BrandIcon, Icon } from "./icon";
import { LiveFace } from "./live-face";

export type PhoneBotStep = {
  icon: IconSvgElement;
  label: string;
  detail: string;
  mono?: boolean;
};

export type PhoneBotData = {
  id: string;
  name: string;
  shape: ShapeId;
  from: string;
  to: string;
  userPrompt: string;
  steps: PhoneBotStep[];
  reply: ReactNode;
  model: { brand: "claude" | "grok" | "gemini"; label: string; effort: string };
};

/*
 * Native iPhone 18 Pro coordinates (425 x 884 chassis holding a true 393 x 852
 * iOS Safari viewport). Scaling the complete assembly cleanly preserves exact
 * Apple concentric radii, machined titanium bezel lighting, antenna bands,
 * Dynamic Island optics, and 1:1 real Acestes Cloud mobile typography/layout.
 */
const CHASSIS_W = 425;
const CHASSIS_H = 884;
const PAD_X = 4; // room for side hardware buttons protruding beyond the rail
const TOTAL_W = CHASSIS_W + PAD_X * 2;
const TOTAL_H = CHASSIS_H;

const RAISED = "#0a0a0a";
const CONTROL = "#141414";
const GROUND = "linear-gradient(to bottom, rgb(255 255 255 / 0.025), rgb(255 255 255 / 0) 420px)";
const MONO = "font-[family-name:var(--font-app-mono)]";
const IOS_SANS = "font-[-apple-system,BlinkMacSystemFont,'SF_Pro_Text','SF_Pro_Display',var(--font-sans)]";

const RING = 2 * Math.PI * 7;
const ringFill = (percent: number) => `${(percent / 100) * RING} ${RING}`;

const PREVIEW_SERVICES = [
  { name: "API Gateway", latency: "18 ms" },
  { name: "Spaceyard VMs", latency: "42 ms" },
  { name: "Telegram Relay", latency: "24 ms" },
  { name: "Model Router", latency: "31 ms" },
];

const SANDBOX_FILES = [
  { name: "src/App.tsx", size: "3.4 KB", active: true },
  { name: "src/endpoints.ts", size: "1.1 KB", active: false },
  { name: "package.json", size: "612 B", active: false },
];

type DockTab = "preview" | "files" | "desktop";

/**
 * Photorealistic iPhone 18 Pro hardware mockup running the real Acestes Cloud
 * mobile web UI inside iOS Safari (cloud.tryacestes.com).
 */
export function CloudPhoneMock({
  bot,
  className = "",
}: {
  bot: PhoneBotData;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(268 / TOTAL_W);
  const [dockOpen, setDockOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("preview");

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / TOTAL_W);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const brandTint =
    bot.model.brand === "claude"
      ? "text-[#d97757]"
      : bot.model.brand === "gemini"
        ? "text-[#7aa7ff]"
        : "text-white";

  return (
    <div
      ref={host}
      aria-label="Acestes Cloud running in Safari on iPhone 18 Pro"
      className={`relative w-full select-none ${className}`}
      style={{ height: TOTAL_H * scale }}
    >
      <div
        className="relative origin-top-left antialiased"
        style={{
          width: TOTAL_W,
          height: TOTAL_H,
          transform: `scale(${scale})`,
          filter:
            "drop-shadow(0 46px 76px rgba(0,0,0,0.88)) drop-shadow(0 18px 28px rgba(0,0,0,0.68)) drop-shadow(0 0 42px rgba(124,58,237,0.22))",
        }}
      >
        {/* Left hardware buttons: Action, Volume Up, Volume Down */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[166px] left-[0.5px] h-[34px] w-[4px] rounded-l-[2.5px]"
          style={{
            background: "linear-gradient(180deg, #a7a9b2 0%, #6f727b 22%, #3a3c42 78%, #202126 100%)",
            boxShadow: "inset 1px 0 0 rgba(255,255,255,0.45), -1px 0 2px rgba(0,0,0,0.7)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[226px] left-[0.5px] h-[64px] w-[4px] rounded-l-[2.5px]"
          style={{
            background: "linear-gradient(180deg, #b0b3bc 0%, #767982 18%, #41434a 80%, #24252b 100%)",
            boxShadow: "inset 1px 0 0 rgba(255,255,255,0.45), -1px 0 2px rgba(0,0,0,0.7)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[308px] left-[0.5px] h-[64px] w-[4px] rounded-l-[2.5px]"
          style={{
            background: "linear-gradient(180deg, #a8abb4 0%, #6e717a 18%, #3c3e45 80%, #202126 100%)",
            boxShadow: "inset 1px 0 0 rgba(255,255,255,0.4), -1px 0 2px rgba(0,0,0,0.7)",
          }}
        />

        {/* Right hardware buttons: Side Power button + lower flush Camera Control */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[256px] right-[0.5px] h-[98px] w-[4px] rounded-r-[2.5px]"
          style={{
            background: "linear-gradient(180deg, #b5b8c2 0%, #787b85 16%, #3f4148 82%, #23242a 100%)",
            boxShadow: "inset -1px 0 0 rgba(255,255,255,0.42), 1px 0 2px rgba(0,0,0,0.7)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[558px] right-[1.5px] h-[66px] w-[2.5px] rounded-r-[2px]"
          style={{
            background: "linear-gradient(180deg, #54565e 0%, #2d2e34 50%, #4e5058 100%)",
            boxShadow: "inset 0 1px 1px rgba(0,0,0,0.85), inset 0 -1px 1px rgba(255,255,255,0.18)",
          }}
        />

        {/* Outer Machined Titanium Unibody Frame (425 x 884, concentric 68px radius) */}
        <div
          className="relative mx-auto overflow-hidden rounded-[68px] p-[5.5px]"
          style={{
            width: CHASSIS_W,
            height: CHASSIS_H,
            clipPath: "inset(0 round 68px)",
            background:
              "linear-gradient(142deg, #c2c5ce 0%, #7d808a 10%, #464850 24%, #2d2e34 45%, #5b5e67 66%, #9fa2ac 82%, #686b74 92%, #b4b7c0 100%)",
            boxShadow:
              "inset 0 1.5px 1.5px rgba(255,255,255,0.58), inset 0 -1.5px 2px rgba(0,0,0,0.68), inset 1.5px 0 1.5px rgba(255,255,255,0.32), inset -1.5px 0 1.5px rgba(255,255,255,0.28)",
          }}
        >
          {/* Authentic Titanium Antenna Dielectric Bands (4 rail seams) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[82px] left-0 z-10 h-[5px] w-[5.5px] bg-[#2a2b30]/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[82px] right-0 z-10 h-[5px] w-[5.5px] bg-[#2a2b30]/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[82px] left-0 z-10 h-[5px] w-[5.5px] bg-[#2a2b30]/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[82px] right-0 z-10 h-[5px] w-[5.5px] bg-[#2a2b30]/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-[86px] z-10 h-[5.5px] w-[5px] bg-[#2a2b30]/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-[86px] z-10 h-[5.5px] w-[5px] bg-[#2a2b30]/90"
          />

          {/* Inner Titanium Chamfer Gasket + Jet-Black Ceramic Shield OLED Bezel */}
          <div
            className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[62.5px] bg-[#000000] p-[10.5px]"
            style={{
              clipPath: "inset(0 round 62.5px)",
              boxShadow:
                "0 0 0 1px rgba(0,0,0,0.92), inset 0 0 0 1px rgba(255,255,255,0.085), inset 0 1px 2px rgba(255,255,255,0.14)",
            }}
          >
            {/* Recessed Earpiece Speaker Slit embedded in top Ceramic Shield bezel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[3.5px] left-1/2 z-40 h-[3.5px] w-[60px] -translate-x-1/2 rounded-full bg-[#121316]"
              style={{
                boxShadow: "inset 0 1px 1.5px rgba(0,0,0,0.95), 0 0.5px 0 rgba(255,255,255,0.12)",
              }}
            />

            {/* Real 393 x 852 Super Retina XDR OLED Display (52px concentric corners) */}
            <div
              className="relative isolate flex h-[852px] w-[393px] flex-col overflow-hidden rounded-[52px] bg-black font-sans text-white"
              style={{ clipPath: "inset(0 round 52px)", transform: "translateZ(0)" }}
            >
              {/* Sleek iPhone 18 Pro Dynamic Island with Face ID window & sapphire camera optics */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[12px] left-1/2 z-40 flex h-[31px] w-[108px] -translate-x-1/2 items-center justify-between rounded-full bg-black px-[10px]"
                style={{
                  boxShadow: "0 0 0 0.75px rgba(255,255,255,0.06), inset 0 1px 2px rgba(255,255,255,0.04)",
                }}
              >
                {/* Face ID infrared sensor pill */}
                <span className="h-[8px] w-[22px] rounded-full bg-[#090b10] ring-1 ring-white/[0.03]" />

                {/* Multi-coated optical front camera lens */}
                <span
                  className="relative grid size-[13px] place-items-center rounded-full"
                  style={{
                    background: "radial-gradient(circle at 50% 50%, #05070d 45%, #121726 78%, #070910 100%)",
                    boxShadow: "0 0 0 1px rgba(255,255,255,0.08), inset 0 1px 2px rgba(0,0,0,0.9)",
                  }}
                >
                  <span
                    className="size-[7.5px] rounded-full"
                    style={{
                      background:
                        "radial-gradient(circle at 38% 36%, #3f6bff 0%, #1d2c68 38%, #091024 72%, #04060c 100%)",
                    }}
                  />
                  <span className="absolute top-[2.5px] left-[3px] size-[2.2px] rounded-full bg-white/70" />
                </span>
              </div>

              {/* Authentic iOS Status Bar (54px tall, flush on pure black .app-ground) */}
              <div
                className={`relative z-30 flex h-[54px] shrink-0 items-center justify-between bg-black px-[28px] pt-[6px] text-[15px] font-semibold tracking-[-0.02em] text-white ${IOS_SANS}`}
              >
                <span className="w-[74px] text-center tabular-nums">9:41</span>

                <div className="flex w-[86px] items-center justify-end gap-[6px]">
                  {/* Apple 4-bar cellular signal */}
                  <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true">
                    <rect x="0.5" y="7.5" width="3" height="4.5" rx="1" fill="white" />
                    <rect x="5" y="5.2" width="3" height="6.8" rx="1" fill="white" />
                    <rect x="9.5" y="2.8" width="3" height="9.2" rx="1" fill="white" />
                    <rect x="14" y="0.5" width="3" height="11.5" rx="1" fill="white" />
                  </svg>

                  {/* Apple Wi-Fi arcs */}
                  <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true">
                    <path
                      d="M8 9.6C8.83 9.6 9.5 10.27 9.5 11.1C9.5 11.93 8.83 12.6 8 12.6C7.17 12.6 6.5 11.93 6.5 11.1C6.5 10.27 7.17 9.6 8 9.6Z"
                      fill="white"
                      transform="translate(0 -0.8)"
                    />
                    <path
                      d="M4.6 7.5C5.55 6.65 6.72 6.2 8 6.2C9.28 6.2 10.45 6.65 11.4 7.5"
                      stroke="white"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    />
                    <path
                      d="M1.8 4.6C3.52 3.05 5.66 2.2 8 2.2C10.34 2.2 12.48 3.05 14.2 4.6"
                      stroke="white"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Apple iOS Battery */}
                  <svg width="27" height="13" viewBox="0 0 27 13" fill="none" aria-hidden="true">
                    <rect
                      x="0.75"
                      y="0.75"
                      width="22.5"
                      height="11.5"
                      rx="3.4"
                      stroke="white"
                      strokeOpacity="0.42"
                      strokeWidth="1.2"
                    />
                    <rect x="2.6" y="2.6" width="17.2" height="7.8" rx="1.8" fill="white" />
                    <path
                      d="M24.8 4.4C25.7 4.75 26.2 5.55 26.2 6.5C26.2 7.45 25.7 8.25 24.8 8.6V4.4Z"
                      fill="white"
                      fillOpacity="0.48"
                    />
                  </svg>
                </div>
              </div>

              {/* REAL Acestes Cloud Mobile Viewport (.app-ground) */}
              <div
                className="flex min-h-0 flex-1 flex-col gap-1.5 px-2 pt-0.5 pb-2"
                style={{ backgroundColor: "#000", backgroundImage: GROUND }}
              >
                {/* Exact Real CloudTitleBar (h-10, mobile responsive: user displayName hidden below sm) */}
                <header className="flex h-10 shrink-0 items-center justify-between px-0.5">
                  <div className="flex items-center gap-0.5">
                    <span className="grid size-8 place-items-center rounded-xl text-gray-400">
                      <Icon icon={SidebarLeftIcon} size={16} strokeWidth={1.75} />
                    </span>
                    <span className="grid size-8 place-items-center rounded-xl text-gray-400 opacity-35">
                      <Icon icon={ArrowLeft02Icon} size={15} strokeWidth={1.75} />
                    </span>
                    <span className="grid size-8 place-items-center rounded-xl text-gray-400 opacity-35">
                      <Icon icon={ArrowRight02Icon} size={15} strokeWidth={1.75} />
                    </span>
                    <span className="mx-1 h-4 w-px bg-white/[0.1]" />
                    <span className="grid size-8 place-items-center rounded-xl text-gray-400">
                      <Icon icon={Home01Icon} size={15} strokeWidth={1.75} />
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDockOpen((v) => !v);
                        setDockTab("desktop");
                      }}
                      className="flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.08] px-2 text-xs font-medium text-gray-300 transition-colors hover:bg-[#141414]"
                    >
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      <span>Spaceyard</span>
                      <span className="text-neutral-500 tabular-nums">1 preview</span>
                    </button>

                    {/* Exact mobile Account trigger: initial square only (displayName has hidden sm:inline) */}
                    <div className="flex h-7 items-center rounded-lg px-1.5 text-xs font-medium text-gray-200">
                      <span className="grid size-5 place-items-center rounded-md bg-white text-[10px] font-semibold text-black">
                        B
                      </span>
                    </div>
                  </div>
                </header>

                {/* Exact Real #0a0a0a Rounded CloudConversationView Card */}
                <div
                  className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[16px]"
                  style={{ background: RAISED }}
                >
                  {/* Conversation Pane */}
                  <div className="relative flex min-h-0 flex-1 flex-col">
                    {/* Exact progressive blur veil */}
                    <div className="app-chat-top-veil" aria-hidden="true">
                      <div className="app-chat-top-veil-blur app-chat-top-veil-blur-1" />
                      <div className="app-chat-top-veil-blur app-chat-top-veil-blur-2" />
                      <div className="app-chat-top-veil-scrim" />
                    </div>

                    {/* Exact floating top-center AgentMark + name pill (CloudConversationView.tsx lines 633-650) */}
                    <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                      <span className="flex drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
                        <LiveFace shape={bot.shape} from={bot.from} to={bot.to} size={36} />
                      </span>
                      <span className="-mt-1 max-w-[11rem] truncate rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11.5px] leading-4 font-medium tracking-[-0.01em] text-white backdrop-blur-md">
                        {bot.name}
                      </span>
                    </div>

                    {/* Exact top-right CloudConversationView controls (:5173 + Sandbox + More) */}
                    <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDockOpen(true);
                          setDockTab("preview");
                        }}
                        className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                          dockOpen && dockTab === "preview"
                            ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                            : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                        }`}
                      >
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        <span className="tabular-nums">:5173</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDockOpen((v) => !v)}
                        className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                          dockOpen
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

                    {/* Exact Real Transcript */}
                    <div className="relative flex min-h-0 flex-1 flex-col">
                      <div className="app-chat-top-fade relative min-h-0 flex-1 overflow-hidden">
                        <div className="flex w-full flex-col gap-3 px-3.5 pt-[98px] pb-3">
                          <div className="flex justify-end">
                            <div className="max-w-[88%] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[13px] leading-relaxed text-black">
                              {bot.userPrompt}
                            </div>
                          </div>

                          <div className="space-y-0.5">
                            {bot.steps.map((step) => (
                              <div
                                key={step.label + step.detail}
                                className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md pr-1.5 pl-1.5 text-neutral-400"
                              >
                                <Icon icon={step.icon} size={13} strokeWidth={1.85} className="shrink-0 text-neutral-500" />
                                <span className="shrink-0 text-[11.5px] font-medium">{step.label}</span>
                                <span className={`truncate text-[11px] text-neutral-500 ${step.mono ? MONO : ""}`}>
                                  {step.detail}
                                </span>
                                <Icon icon={ArrowDown01Icon} size={12} strokeWidth={2} className="shrink-0 text-neutral-600" />
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-col items-start">
                            <div className="max-w-[95%] rounded-[20px] rounded-bl-md bg-white/[0.055] px-3.5 py-2.5 text-[13px] leading-[1.6] text-gray-200">
                              {bot.reply}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Exact Real Acestes Composer (hidden only when bottom sandbox drawer is expanded) */}
                    {!dockOpen && (
                      <div className="w-full shrink-0 px-2.5 pt-1 pb-2.5">
                        <div className="w-full rounded-[20px] border border-white/[0.07] bg-white/[0.025] p-1">
                          <div className="flex items-center gap-2 px-2.5 pt-0.5 pb-1 leading-5">
                            <span className="shrink-0 rounded-md bg-violet-500/10 px-1.5 text-[11px] font-medium text-violet-300">
                              Cloud sandbox
                            </span>
                            <div className="ml-auto flex items-center gap-2">
                              <span className="flex h-5 shrink-0 items-center gap-1.5 px-1 text-[11px] leading-none font-medium tabular-nums">
                                <span className="text-neutral-500">Plan</span>
                                <span className="relative h-[3px] w-7 overflow-hidden rounded-full bg-white/[0.09]">
                                  <span className="absolute inset-y-0 left-0 w-[16%] rounded-full bg-neutral-300/80" />
                                </span>
                                <span className="text-neutral-400">84%</span>
                              </span>
                            </div>
                          </div>

                          <div className="relative rounded-2xl border bg-white/[0.035]" style={{ borderColor: CONTROL }}>
                            <div className="min-h-[2.45rem] px-3.5 pt-2.5 pb-1 text-[13px] leading-relaxed text-gray-600">
                              Message {bot.name}...
                            </div>
                            <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
                              <span className="flex h-7 items-center gap-0.5 rounded-xl pr-1 pl-1.5 text-gray-600">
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

                              <div className="ml-auto flex items-center gap-0.5">
                                <span className="grid size-7 shrink-0 place-items-center text-gray-400">
                                  <svg width="16" height="16" viewBox="0 0 16 16">
                                    <circle
                                      cx="8"
                                      cy="8"
                                      r="7"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeOpacity="0.22"
                                      strokeWidth="2"
                                    />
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
                                <span className="flex h-7 items-center gap-1 rounded-xl pr-1 pl-1.5 text-[11px] text-gray-400">
                                  <BrandIcon name={bot.model.brand} size={13} className={brandTint} />
                                  <span className="font-medium text-gray-300">{bot.model.label}</span>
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
                    )}
                  </div>

                  {/* Exact Real Mobile Column-Docked CloudSandboxWorkspace (when :5173 or Sandbox tapped) */}
                  {dockOpen && (
                    <div className="flex h-[320px] shrink-0 flex-col border-t border-white/[0.06]" style={{ background: RAISED }}>
                      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-white/[0.06] px-2">
                        <div className="inline-flex items-center rounded-xl bg-[#141414]/80 p-0.5">
                          {(
                            [
                              { id: "preview", label: "Preview", icon: Globe02Icon, badge: 1 },
                              { id: "files", label: "Files", icon: Folder01Icon, badge: 0 },
                              { id: "desktop", label: "Desktop", icon: ComputerIcon, badge: 0 },
                            ] as const
                          ).map((item) => {
                            const active = dockTab === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setDockTab(item.id)}
                                className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
                                  active ? "bg-black text-white shadow-sm" : "text-neutral-400 hover:text-white"
                                }`}
                              >
                                <Icon icon={item.icon} size={12} strokeWidth={1.8} />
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
                        <button
                          type="button"
                          aria-label="Hide workspace drawer"
                          onClick={() => setDockOpen(false)}
                          className="ml-auto grid size-7 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-[#141414] hover:text-white"
                        >
                          <Icon icon={Cancel01Icon} size={14} strokeWidth={1.8} />
                        </button>
                      </div>

                      <div className="min-h-0 flex-1 overflow-hidden p-3">
                        {dockTab === "preview" && (
                          <div className="flex h-full flex-col">
                            <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-neutral-400">
                              <span className={`truncate ${MONO}`}>https://5173-sbx-4f2a.spaceyard.dev</span>
                              <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                200 OK
                              </span>
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              <span className="grid size-5 place-items-center rounded-full bg-emerald-500/20 text-emerald-300">
                                <Icon icon={Tick02Icon} size={11} strokeWidth={2.4} />
                              </span>
                              <span className="text-[13px] font-semibold text-white">All systems operational</span>
                            </div>
                            <div className="mt-2.5 space-y-1.5">
                              {PREVIEW_SERVICES.map((svc) => (
                                <div
                                  key={svc.name}
                                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-1.5 text-[11.5px]"
                                >
                                  <span className="flex items-center gap-2 text-neutral-200">
                                    <span className="size-1.5 rounded-full bg-emerald-400" />
                                    <span>{svc.name}</span>
                                  </span>
                                  <span className={`text-[11px] text-neutral-400 tabular-nums ${MONO}`}>{svc.latency}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {dockTab === "files" && (
                          <div className="space-y-1.5">
                            {SANDBOX_FILES.map((file) => (
                              <div
                                key={file.name}
                                className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[12px] ${
                                  file.active ? "bg-white/[0.07] text-white" : "text-neutral-400"
                                }`}
                              >
                                <span className={MONO}>{file.name}</span>
                                <span className="text-[11px] text-neutral-500 tabular-nums">{file.size}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {dockTab === "desktop" && (
                          <div className="flex h-full flex-col justify-between rounded-xl border border-white/[0.08] bg-[#08090c] p-3">
                            <div className="flex items-center justify-between text-[11.5px] text-neutral-300">
                              <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-emerald-400" />
                                <span>linux-main · Spaceyard VM</span>
                              </span>
                              <span className={`text-neutral-500 ${MONO}`}>Ubuntu 24.04</span>
                            </div>
                            <div className={`space-y-1 text-[11px] text-neutral-400 ${MONO}`}>
                              <div className="text-emerald-400">$ npm run dev -- --host 0.0.0.0</div>
                              <div>VITE v6.2.1 ready in 214 ms</div>
                              <div className="text-violet-300">Local: http://0.0.0.0:5173/</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Authentic iOS Safari Mobile Browser Bottom Bar */}
              <div
                className={`relative z-30 shrink-0 rounded-b-[52px] border-t border-white/[0.08] bg-[#161619] px-5 pt-2.5 pb-2.5 ${IOS_SANS}`}
              >
                {/* Floating Safari Address Pill */}
                <div
                  className="flex h-[42px] items-center justify-between rounded-[14px] bg-[#2a2a2e]/95 px-3.5 text-[15px] text-white"
                  style={{ boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.12), 0 4px 12px rgba(0,0,0,0.35)" }}
                >
                  {/* iOS Safari Page Settings / Reader glyph */}
                  <svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true" className="text-white/75">
                    <rect x="1" y="2.2" width="15" height="2" rx="1" fill="currentColor" />
                    <rect x="1" y="6.2" width="11" height="2" rx="1" fill="currentColor" />
                    <rect x="1" y="10.2" width="13" height="2" rx="1" fill="currentColor" />
                  </svg>

                  <span className="flex items-center gap-1.5 truncate font-normal tracking-[-0.015em] text-white/95">
                    <svg width="11" height="13" viewBox="0 0 11 13" fill="none" aria-hidden="true" className="shrink-0 text-white/55">
                      <path
                        d="M3 5.5V4C3 2.62 4.12 1.5 5.5 1.5C6.88 1.5 8 2.62 8 4V5.5"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                      <rect x="1.5" y="5.5" width="8" height="6.2" rx="1.6" fill="currentColor" />
                    </svg>
                    <span className="truncate">cloud.tryacestes.com</span>
                  </span>

                  {/* iOS Safari Reload Arrow */}
                  <svg width="15" height="16" viewBox="0 0 15 16" fill="none" aria-hidden="true" className="text-white/75">
                    <path
                      d="M12.3 8.3A4.9 4.9 0 1 1 10.6 4.4"
                      stroke="currentColor"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                    <path
                      d="M10.8 1.9V4.8H7.9"
                      stroke="currentColor"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {/* iOS Safari Navigation Toolbar */}
                <div className="mt-2.5 flex items-center justify-between px-4 text-white/80">
                  {/* Back */}
                  <svg width="11" height="18" viewBox="0 0 11 18" fill="none" aria-hidden="true">
                    <path d="M9.5 1.8L2.2 9L9.5 16.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {/* Forward (inactive) */}
                  <svg width="11" height="18" viewBox="0 0 11 18" fill="none" aria-hidden="true" className="opacity-28">
                    <path d="M1.5 1.8L8.8 9L1.5 16.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {/* Share */}
                  <svg width="17" height="20" viewBox="0 0 17 20" fill="none" aria-hidden="true">
                    <path d="M8.5 2V12.2M8.5 2L5 5.5M8.5 2L12 5.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
                    <path
                      d="M4.2 8.2H3C2.17 8.2 1.5 8.87 1.5 9.7V16.8C1.5 17.63 2.17 18.3 3 18.3H14C14.83 18.3 15.5 17.63 15.5 16.8V9.7C15.5 8.87 14.83 8.2 14 8.2H12.8"
                      stroke="currentColor"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    />
                  </svg>
                  {/* Bookmarks */}
                  <svg width="20" height="18" viewBox="0 0 20 18" fill="none" aria-hidden="true">
                    <path
                      d="M10 3.6C8.3 2.3 5.3 1.8 2 2.4V15.2C5.3 14.6 8.3 15.1 10 16.4M10 3.6C11.7 2.3 14.7 1.8 18 2.4V15.2C14.7 14.6 11.7 15.1 10 16.4M10 3.6V16.4"
                      stroke="currentColor"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {/* Tabs */}
                  <svg width="19" height="19" viewBox="0 0 19 19" fill="none" aria-hidden="true">
                    <rect x="2.2" y="5.6" width="11" height="11" rx="2.4" stroke="currentColor" strokeWidth="1.6" />
                    <path
                      d="M6.2 5.4V4.2C6.2 3.1 7.1 2.2 8.2 2.2H14.8C15.9 2.2 16.8 3.1 16.8 4.2V10.8C16.8 11.9 15.9 12.8 14.8 12.8H13.4"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Authentic iOS Home Indicator */}
                <div className="mt-3 flex justify-center">
                  <span aria-hidden="true" className="h-[5px] w-[140px] rounded-full bg-white/85" />
                </div>
              </div>

              {/* Subtle Ceramic Shield studio reflection along upper-left glass edge */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-50 rounded-[52px]"
                style={{
                  background:
                    "linear-gradient(128deg, rgba(255,255,255,0.065) 0%, rgba(255,255,255,0.015) 18%, transparent 36%)",
                  boxShadow: "inset 0 0 0 0.75px rgba(255,255,255,0.06)",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
