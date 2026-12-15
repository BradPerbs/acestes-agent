"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Attachment01Icon,
  BrainIcon,
  Calendar03Icon,
  Cancel01Icon,
  CircleArrowUp02Icon,
  CommandLineIcon,
  ComputerIcon,
  CreditCardIcon,
  Edit02Icon,
  File01Icon,
  Folder01Icon,
  Globe02Icon,
  Home01Icon,
  ImageAdd01Icon,
  Key01Icon,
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
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import type { ShapeId } from "@/lib/face/renderer";
import { site } from "@/lib/site";
import { BrandIcon, Icon } from "./icon";
import { LiveFace } from "./live-face";
import { StillFace } from "./still-face";

/*
 * Interactive replica of the live Acestes Cloud browser panel
 * (cloud.tryacestes.com), drawn at the app's native 1200x760 canvas and scaled
 * to fit cleanly inside the /cloud hero just like AppMock on the homepage.
 */

const W = 1200;
const H = 760;

const RAISED = "#0a0a0a";
const CONTROL = "#141414";
const GROUND = "linear-gradient(to bottom, rgb(255 255 255 / 0.025), rgb(255 255 255 / 0) 420px)";
const MONO = "font-[family-name:var(--font-app-mono)]";

type WorkspaceTab = "preview" | "files" | "desktop";

type BotStep = {
  icon: IconSvgElement;
  label: string;
  detail: string;
  mono?: boolean;
};

type CloudBot = {
  id: string;
  name: string;
  subtitle: string;
  shape: ShapeId;
  from: string;
  to: string;
  online?: boolean;
  userPrompt: string;
  steps: BotStep[];
  reply: ReactNode;
  model: { brand: "claude" | "grok" | "gemini"; label: string };
  defaultTab: WorkspaceTab;
};

const BOTS: CloudBot[] = [
  {
    id: "builder",
    name: "App Builder",
    subtitle: "Preview live on :5173",
    shape: "squircle",
    from: "#7C3AED",
    to: "#C084FC",
    online: true,
    userPrompt: "Build a live status page for our API endpoints, start the dev server and share the preview link.",
    steps: [
      { icon: ComputerIcon, label: "Start sandbox", detail: "linux-main · Spaceyard VM" },
      { icon: Edit02Icon, label: "Write", detail: "src/App.tsx, src/endpoints.ts", mono: true },
      { icon: CommandLineIcon, label: "Run", detail: "npm run dev -- --host 0.0.0.0", mono: true },
      { icon: Globe02Icon, label: "Expose port", detail: "5173 -> 5173-sbx-4f2a.spaceyard.dev", mono: true },
    ],
    reply: (
      <>
        <strong className="font-semibold text-white">Live on port 5173.</strong> All 5 endpoints are healthy and
        refreshing every 30 seconds. Open the <strong className="font-medium text-white">Preview</strong> tab on the
        right or share the HTTPS link.
      </>
    ),
    model: { brand: "claude", label: "Opus 5.5" },
    defaultTab: "preview",
  },
  {
    id: "watch",
    name: "Server Watch",
    subtitle: "03:16 · shop-1 recovered",
    shape: "triangle",
    from: "#059669",
    to: "#34D399",
    online: true,
    userPrompt: "Watch prod servers overnight. Clear old logs if disk passes 90% and message me on Telegram.",
    steps: [
      { icon: Calendar03Icon, label: "Schedule", detail: "Every 5 min · 24/7 cloud job" },
      { icon: CommandLineIcon, label: "Run", detail: "df -h /var/log && journalctl --vacuum-size=500M", mono: true },
      { icon: Tick02Icon, label: "Verify", detail: "https://shop.example.com returned 200 OK" },
    ],
    reply: (
      <>
        At <strong className="font-semibold text-white">03:12</strong>, <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>shop-1</code> hit 94% disk. I
        cleared 14 GB of old logs, confirmed HTTP 200 and sent a summary to your Telegram.
      </>
    ),
    model: { brand: "grok", label: "Grok" },
    defaultTab: "desktop",
  },
  {
    id: "brief",
    name: "Morning Brief",
    subtitle: "08:00 · 4 PRs summarized",
    shape: "halo",
    from: "#D97706",
    to: "#FBBF24",
    userPrompt: "Every weekday at 08:00 check GitHub PRs, Stripe revenue and open Linear tickets.",
    steps: [
      { icon: PlugSocketIcon, label: "Connectors", detail: "GitHub · Stripe · Linear" },
      { icon: BrainIcon, label: "Memory", detail: "Saved weekday 08:00 digest layout" },
      { icon: File01Icon, label: "Write", detail: "/workspace/briefs/2026-12-15.md", mono: true },
    ],
    reply: (
      <>
        <strong className="font-semibold text-white">Today&apos;s brief is ready:</strong> 4 PRs merged overnight,
        $4,280 in new Stripe subscriptions (+18%), and 2 priority tickets waiting in Linear.
      </>
    ),
    model: { brand: "gemini", label: "Gemini Neon" },
    defaultTab: "files",
  },
  {
    id: "telegram",
    name: "Telegram Ops",
    subtitle: "Online 24/7 on Telegram",
    shape: "spark",
    from: "#307AF0",
    to: "#38D2F2",
    online: true,
    userPrompt: "Pair this bot with @acestes_ops_bot so I can run tasks and check deploys from my phone.",
    steps: [
      { icon: Key01Icon, label: "Secret", detail: "Encrypted TELEGRAM_BOT_TOKEN" },
      { icon: PlugSocketIcon, label: "Channel", detail: "Telegram webhook active 24/7" },
    ],
    reply: (
      <>
        <strong className="font-semibold text-white">Paired and online 24/7.</strong> Message{" "}
        <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>@acestes_ops_bot</code> from your phone
        anytime, even while your laptop is closed.
      </>
    ),
    model: { brand: "claude", label: "Opus 5.5" },
    defaultTab: "desktop",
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

function UsageBarsGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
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
      <div className="flex-1 overflow-hidden p-4">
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

          <div className="mt-4 flex-1 space-y-2.5">
            {SERVICES.map((svc, idx) => (
              <div key={svc.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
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
                <div className="mt-2 flex gap-[2px]" aria-hidden="true">
                  {Array.from({ length: 36 }, (_, i) => {
                    const blip = idx === 3 && i === 21;
                    return (
                      <span
                        key={i}
                        className={`h-3 flex-1 rounded-[1.5px] ${blip ? "bg-amber-400/80" : "bg-emerald-500/70"}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between text-[10.5px] text-neutral-500 tabular-nums">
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

function DesktopPane() {
  return (
    <div className="flex h-full flex-col bg-[#08080b]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0c0c10] px-3 text-[11px]">
        <div className="flex items-center gap-2 text-neutral-300">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          <span className="font-medium text-white">linux-main</span>
          <span className="text-neutral-500">2 cores · 4 GB RAM</span>
        </div>
        <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-white">
          Live stream
        </span>
      </div>

      {/* Embedded Spaceyard Linux desktop stream */}
      <div className="relative flex-1 overflow-hidden p-3">
        <div className="relative h-full w-full overflow-hidden rounded-xl border border-white/[0.09] bg-[radial-gradient(110%_85%_at_25%_15%,#4c1d95_0%,#1b1035_45%,#09090d_100%)]">
          {/* Ubuntu top panel */}
          <div className="flex h-6 items-center justify-between bg-black/55 px-3 text-[10px] text-white/75 backdrop-blur-sm">
            <span>Activities</span>
            <span className="tabular-nums">Tue 16:14</span>
            <span>Spaceyard</span>
          </div>

          {/* Browser window inside the cloud desktop */}
          <div className="absolute top-10 right-6 left-4 h-[52%] overflow-hidden rounded-lg border border-white/15 bg-[#0e0e13] shadow-2xl">
            <div className="flex h-6 items-center gap-1.5 border-b border-white/[0.08] bg-[#16161d] px-2.5">
              <span className="size-2 rounded-full bg-[#ff5f57]" />
              <span className="size-2 rounded-full bg-[#febc2e]" />
              <span className="size-2 rounded-full bg-[#28c840]" />
              <span className={`ml-2 text-[9.5px] text-neutral-400 ${MONO}`}>localhost:5173</span>
            </div>
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white">All systems operational</span>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] text-emerald-300">99.98%</span>
              </div>
              {SERVICES.slice(0, 3).map((s) => (
                <div key={s.name} className="flex items-center justify-between rounded bg-white/[0.04] px-2.5 py-1.5 text-[10px]">
                  <span className="text-neutral-200">{s.name}</span>
                  <span className="text-emerald-400 tabular-nums">{s.latency}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Terminal window inside the cloud desktop */}
          <div className="absolute right-4 bottom-8 left-12 h-[35%] overflow-hidden rounded-lg border border-white/15 bg-black/95 shadow-2xl">
            <div className="flex h-5 items-center gap-1.5 border-b border-white/[0.08] bg-[#141418] px-2.5">
              <span className="size-1.5 rounded-full bg-neutral-600" />
              <span className={`text-[9.5px] text-neutral-400 ${MONO}`}>spaceyard@linux-main:~/status-page</span>
            </div>
            <div className={`space-y-1 p-2.5 text-[10px] leading-relaxed ${MONO}`}>
              <p className="text-emerald-400">VITE v6.2.1 ready in 214 ms</p>
              <p className="text-neutral-300">
                ➜ Network: <span className="text-violet-300">https://5173-sbx-4f2a.spaceyard.dev</span>
              </p>
              <p className="text-neutral-500">[check] 5/5 endpoints returned 200 OK</p>
            </div>
          </div>

          {/* Agent cursor over the live desktop */}
          <span className="pointer-events-none absolute top-[44%] left-[56%] z-10" aria-hidden="true">
            <span className="absolute -top-2 -left-2 size-6 rounded-full bg-violet-500/30 ring-1 ring-violet-400/80" />
            <svg width="15" height="18" viewBox="0 0 11 14" className="relative drop-shadow">
              <path d="M1 1l8.5 7.2H5.3L3 12.6z" fill="#fff" stroke="#111" strokeWidth="1" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}

export function CloudAppMock({ frameClassName = "" }: { frameClassName?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [botId, setBotId] = useState<string>(BOTS[0].id);
  const [tab, setTab] = useState<WorkspaceTab>("preview");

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
    <div ref={host} className="w-full" style={{ height: H * scale }}>
      <div
        className={`relative origin-top-left overflow-hidden rounded-[14px] bg-black font-sans text-white antialiased select-none ${frameClassName}`}
        style={{ width: W, height: H, transform: `scale(${scale})` }}
      >
        {/* Subtle browser bar showing cloud.tryacestes.com */}
        <div className="flex h-9 items-center justify-between border-b border-white/[0.07] bg-[#09090b] px-3.5">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
          </div>

          <div className="flex h-6 w-[280px] items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-[11.5px] text-neutral-300">
            <Icon icon={LockIcon} size={11} strokeWidth={2} className="text-emerald-400" />
            <span className={MONO}>cloud.tryacestes.com</span>
          </div>

          <a
            href={site.cloud}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            Open live app
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        {/* Cloud AppShell */}
        <div className="flex h-[calc(100%-36px)] w-full flex-col gap-2 px-3 pt-1.5 pb-3" style={{ backgroundImage: GROUND }}>
          {/* CloudTitleBar */}
          <div className="flex h-9 shrink-0 items-center justify-between px-0.5">
            <div className="flex items-center gap-1">
              {[SidebarLeftIcon, ArrowLeft02Icon, ArrowRight02Icon].map((ic, i) => (
                <span key={i} className="grid size-7 place-items-center rounded-lg text-neutral-400">
                  <Icon icon={ic} size={15} strokeWidth={1.75} />
                </span>
              ))}
              <span className="mx-1 h-4 w-px bg-white/10" />
              <span className="grid size-7 place-items-center rounded-lg text-neutral-400">
                <Icon icon={Home01Icon} size={15} strokeWidth={1.75} />
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab("desktop")}
                className="flex h-7 items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.02] px-2.5 text-[12px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.06]"
              >
                <span className="size-1.5 rounded-full bg-emerald-400" />
                <span>Spaceyard</span>
                <span className="text-neutral-400 tabular-nums">1 preview</span>
              </button>

              <div className="flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.04] pr-2.5 pl-1.5 text-[12px] font-medium text-neutral-200">
                <span className="grid size-5 place-items-center rounded-md bg-white text-[10px] font-semibold text-black">
                  B
                </span>
                <span>Brad</span>
              </div>
            </div>
          </div>

          {/* Main 3-column Cloud Workspace */}
          <div className="flex min-h-0 flex-1 gap-2.5">
            {/* CloudSidebar (Bots mode) */}
            <aside className="flex w-[224px] shrink-0 flex-col rounded-[16px] p-2" style={{ background: RAISED }}>
              <div className="flex items-center justify-between px-2 pt-1 pb-2">
                <span className="text-[12.5px] font-semibold text-white">Your bots</span>
                <div className="flex items-center gap-1">
                  <span className="grid size-6 place-items-center rounded-lg text-neutral-400">
                    <Icon icon={Search01Icon} size={13} strokeWidth={1.8} />
                  </span>
                  <span className="grid size-6 place-items-center rounded-lg bg-white/[0.07] text-white">
                    <Icon icon={PlusSignIcon} size={13} strokeWidth={2} />
                  </span>
                </div>
              </div>

              {/* Bot list */}
              <div className="space-y-1">
                {BOTS.map((bot) => {
                  const active = bot.id === activeBot.id;
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      onClick={() => handleSelectBot(bot)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        active ? "bg-[#16161a] text-white" : "text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-200"
                      }`}
                    >
                      <span className="relative grid size-7 shrink-0 place-items-center">
                        <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={26} />
                        {bot.online && (
                          <span className="absolute right-0 bottom-0 size-2 rounded-full border border-[#0a0a0a] bg-emerald-400" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-inherit">{bot.name}</span>
                        <span className="block truncate text-[11px] text-neutral-500">{bot.subtitle}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Cloud navigation links */}
              <div className="mt-4 border-t border-white/[0.06] pt-3">
                <div className="space-y-0.5 text-[12px] text-neutral-400">
                  {[
                    { icon: PlugSocketIcon, label: "Connectors", badge: "2,600+" },
                    { icon: Calendar03Icon, label: "Schedules", badge: "4 live" },
                    { icon: Key01Icon, label: "Secrets" },
                    { icon: BrainIcon, label: "Memory" },
                  ].map((item) => (
                    <div key={item.label} className="flex h-8 items-center gap-2.5 rounded-lg px-2.5">
                      <Icon icon={item.icon} size={14} strokeWidth={1.75} className="text-neutral-500" />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && <span className="text-[10.5px] text-neutral-500 tabular-nums">{item.badge}</span>}
                    </div>
                  ))}
                </div>
              </div>

              {/* Plan usage card + CloudSidebarFooter */}
              <div className="mt-auto space-y-2 pt-3">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-white">Pro plan</span>
                    <span className="text-emerald-400 tabular-nums">84% left</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                    <div className="h-full w-[16%] rounded-full bg-violet-400" />
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-neutral-500">Shared with Acestes Desktop</p>
                </div>

                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1">
                    <span className="grid size-7 place-items-center rounded-lg text-neutral-400">
                      <Icon icon={Settings01Icon} size={15} strokeWidth={1.75} />
                    </span>
                    <span className="grid size-7 place-items-center rounded-lg text-neutral-400">
                      <UsageBarsGlyph />
                    </span>
                  </div>
                  <span className="grid size-7 place-items-center rounded-lg text-neutral-400">
                    <Icon icon={CreditCardIcon} size={15} strokeWidth={1.75} />
                  </span>
                </div>
              </div>
            </aside>

            {/* Center Conversation Pane */}
            <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[16px]" style={{ background: RAISED }}>
              {/* Floating bot header */}
              <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                <span className="flex drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
                  <LiveFace shape={activeBot.shape} from={activeBot.from} to={activeBot.to} size={36} />
                </span>
                <span className="-mt-1 rounded-full bg-white/[0.09] px-2.5 py-0.5 text-[12px] font-medium text-white backdrop-blur-md">
                  {activeBot.name}
                </span>
              </div>

              <div className="absolute top-2.5 right-3 z-20 flex items-center gap-1">
                <span className="grid size-7 place-items-center rounded-lg bg-black/45 text-neutral-400">
                  <Icon icon={MoreHorizontalIcon} size={16} strokeWidth={2} />
                </span>
              </div>

              {/* Conversation messages */}
              <div className="flex-1 overflow-hidden px-4 pt-20 pb-3">
                <div className="mx-auto flex max-w-[500px] flex-col gap-3">
                  {/* User message */}
                  <div className="flex justify-end">
                    <div className="max-w-[90%] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[12.5px] leading-relaxed text-black">
                      {activeBot.userPrompt}
                    </div>
                  </div>

                  {/* Tool steps */}
                  <div className="space-y-1 pt-0.5">
                    {activeBot.steps.map((step) => (
                      <div
                        key={step.label + step.detail}
                        className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md pr-2 pl-1.5 text-neutral-400"
                      >
                        <Icon icon={step.icon} size={13} strokeWidth={1.85} className="shrink-0 text-neutral-500" />
                        <span className="shrink-0 text-[11.5px] font-medium text-neutral-300">{step.label}</span>
                        <span className={`truncate text-[11px] text-neutral-500 ${step.mono ? MONO : ""}`}>
                          {step.detail}
                        </span>
                        <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="shrink-0 text-neutral-600" />
                      </div>
                    ))}
                  </div>

                  {/* Assistant bubble */}
                  <div className="flex flex-col items-start">
                    <div className="max-w-[94%] rounded-[18px] rounded-bl-md bg-white/[0.055] px-3.5 py-2.5 text-[12.5px] leading-[1.6] text-neutral-200">
                      {activeBot.reply}
                    </div>
                  </div>
                </div>
              </div>

              {/* Cloud Composer */}
              <div className="shrink-0 px-3 pb-3">
                <div className="rounded-[18px] border border-white/[0.07] bg-white/[0.025] p-1">
                  <div className="flex items-center justify-between px-2.5 pt-0.5 pb-1 text-[11px]">
                    <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 font-medium text-violet-300">
                      Spaceyard VM
                    </span>
                    <span className="text-neutral-400 tabular-nums">84% left this month</span>
                  </div>
                  <div className="rounded-2xl border bg-white/[0.035]" style={{ borderColor: CONTROL }}>
                    <div className="min-h-[2.4rem] px-3.5 pt-2.5 pb-1 text-[12.5px] text-neutral-500">
                      Message {activeBot.name}...
                    </div>
                    <div className="flex items-center gap-1 px-2 pb-1.5">
                      <span className="grid size-7 place-items-center rounded-full text-neutral-500">
                        <Icon icon={Shield01Icon} size={14} strokeWidth={1.6} />
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                        <Icon icon={Attachment01Icon} size={14} strokeWidth={1.9} />
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                        <Icon icon={ImageAdd01Icon} size={14} strokeWidth={1.9} />
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        <span className="flex h-7 items-center gap-1.5 rounded-xl px-2 text-[11px] text-neutral-300">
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
                          <span className="font-medium">{activeBot.model.label}</span>
                          <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                        </span>
                        <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                          <Icon icon={Mic01Icon} size={14} strokeWidth={1.9} />
                        </span>
                        <span className="grid size-7 place-items-center rounded-full bg-white text-black">
                          <Icon icon={CircleArrowUp02Icon} size={16} strokeWidth={2} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Docked CloudSandboxWorkspace (Preview | Files | Desktop) */}
            <div
              className="flex w-[420px] shrink-0 flex-col overflow-hidden rounded-[16px] border border-white/[0.06]"
              style={{ background: RAISED }}
            >
              {/* Workspace mode bar matching CloudSandboxWorkspace.tsx */}
              <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0e0e11] px-2">
                <div
                  role="tablist"
                  aria-label="Cloud sandbox views"
                  className="inline-flex items-center rounded-xl bg-white/[0.06] p-0.5"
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
                        className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium transition-colors ${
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

                <div className="flex items-center gap-1 text-neutral-500">
                  <span className="grid size-7 place-items-center rounded-lg">
                    <Icon icon={Maximize01Icon} size={13} strokeWidth={1.8} />
                  </span>
                  <span className="grid size-7 place-items-center rounded-lg">
                    <Icon icon={Cancel01Icon} size={14} strokeWidth={1.8} />
                  </span>
                </div>
              </div>

              {/* Active tab content */}
              <div className="min-h-0 flex-1">
                {tab === "preview" && <PreviewPane />}
                {tab === "files" && <FilesPane />}
                {tab === "desktop" && <DesktopPane />}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
