"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  ArrowUp01Icon,
  BotIcon,
  BrainIcon,
  Calendar03Icon,
  Cancel01Icon,
  CircleArrowUp02Icon,
  Coffee02Icon,
  CommandLineIcon,
  Copy01Icon,
  CpuIcon,
  DashboardSpeed01Icon,
  Database01Icon,
  Edit02Icon,
  File01Icon,
  GitBranchIcon,
  Home01Icon,
  Layers01Icon,
  Mic01Icon,
  MoreHorizontalIcon,
  Notification03Icon,
  PencilEdit02Icon,
  PlugSocketIcon,
  PlusMinusSquare01Icon,
  PlusSignIcon,
  RefreshIcon,
  Search01Icon,
  ServerStack03Icon,
  Settings01Icon,
  Shield01Icon,
  SidebarLeftIcon,
  SidebarRightIcon,
  StopCircleIcon,
  Tick02Icon,
  Undo02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { gsap, prefersReducedMotion, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import { useGlint, useSpin } from "./motion-fx";
import { StillFace } from "./still-face";
import { BrandIcon, Icon } from "./icon";
import { LiveFace } from "./live-face";

/*
 * A replica of the Acestes window on its Black theme, drawn at the app's own
 * size and scaled to fit. Surfaces, type and spacing come from the renderer
 * (src/renderer: App.jsx, TitleBar, Sidebar, ConversationView, the composer in
 * AssistantConversation, ToolCall, ToolGroup, ApprovalRequest, DiffView,
 * TurnFooter, WorkingIndicator, ContextRing, ModelMenu and StatusBar) and the
 * session is the one in the README demo.
 */

const W = 1200;
const H = 760;

/** The violet agent's ink on a dark theme (agentInk in lib/agent-colors.js). */
const VIOLET = "#a375f2";

// Default dark theme ramp (DEFAULT_APP_COLORS in lib/app-colors.js)
const RAISED = "#1c1c1e";
const CONTROL = "#27272a";
const HOVER = "#323236";

/** The sidebar's list fading out at its foot (.sidebar-list-fade, at its full 72px). */
const LIST_FADE =
  "linear-gradient(to bottom, #000 calc(100% - 72px), rgb(0 0 0 / 0.9) calc(100% - 54px), rgb(0 0 0 / 0.6) calc(100% - 36px), rgb(0 0 0 / 0.25) calc(100% - 18px), transparent)";

const TITLE = "Checkout tests failing after #212";
/** Another chat, at work in its own tab while this one runs, and done partway through. */
const ELSEWHERE = "Audit sudoers on prod";
const CHATS = [
  "Slow staging builds since Monday",
  "Playbook for checkout staging deploys",
  "Failed SSH logins on bastion",
  "Disk filling up on db-01",
  "Renew TLS certs before Friday",
  "Postgres replica lag on db-02",
  "Upgrade nginx on the web fleet",
  "Why the backup cron never ran",
  "Clean up old Docker images",
  "Grafana alert noise",
  "Rotate the deploy keys",
  "Firewall rules for the new VPN",
  "Move app logs to Loki",
];

const MONO = "font-[family-name:var(--font-app-mono)]";

/** ContextRing.jsx: a 16px ring, r 7. */
const RING = 2 * Math.PI * 7;
const ringFill = (percent: number) => `${(percent / 100) * RING} ${RING}`;

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function Code({ children }: { children: ReactNode }) {
  return <code className={`rounded bg-white/10 px-1 py-0.5 ${MONO} text-[0.85em]`}>{children}</code>;
}

/** Markdown's text in a borderless assistant bubble: 13px at 1.65. Reveals as it streams in over a hidden copy when animated. */
function Prose({ name, animated = true, children }: { name: string; animated?: boolean; children: ReactNode }) {
  return (
    <div data-step={name} className="flex flex-col items-start">
      <div className="max-w-[90%] min-w-0 rounded-[20px] rounded-bl-md bg-white/[0.055] px-3.5 py-2 text-[13px] leading-[1.65] text-gray-200">
        {animated ? (
          <div className="grid">
            <div className="invisible col-start-1 row-start-1">{children}</div>
            <div data-type className="col-start-1 row-start-1">
              {children}
            </div>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/** WorkingIndicator.jsx's phrase, with the light passing over it. */
function Phrase() {
  const ref = useGlint<HTMLSpanElement>();
  return (
    <span className="grid overflow-hidden">
      <span ref={ref} data-phrase className="app-glint whitespace-nowrap">
        Thinking
      </span>
    </span>
  );
}

/** WorkingIndicator.jsx's spinner: a chat at work, on its tab, its row and its working line. */
function Ring() {
  const ref = useSpin<SVGSVGElement>();
  return (
    <svg ref={ref} viewBox="0 0 12 12" className="size-3 shrink-0" aria-hidden="true">
      <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.2" />
      <circle
        cx="6"
        cy="6"
        r="4.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="7.5 30"
      />
    </svg>
  );
}

/** Done while you were elsewhere: a white dot on its tab, a blue dot on its sidebar row. */
function Dot() {
  return <span className="size-1.5 rounded-full bg-white" />;
}

function RowDot() {
  return <span className="size-2 rounded-full bg-blue-400" />;
}

/** A finished tool call: ToolCall.jsx's minimal inline step row. */
function ToolRow({
  name,
  icon,
  label,
  detail,
  mono,
  chip,
  open,
  children,
}: {
  name: string;
  icon?: IconSvgElement;
  label: string;
  detail?: string;
  mono?: boolean;
  chip?: string;
  open?: boolean;
  children?: ReactNode;
}) {
  return (
    <div data-step={name} className="-mt-1.5 overflow-hidden">
      <div className="inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-md pr-1.5 pl-2 text-neutral-400">
        {icon ? (
          <Icon icon={icon} size={13} strokeWidth={1.85} className="shrink-0 text-neutral-500" />
        ) : (
          <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
        )}
        <span className="shrink-0 text-[11.5px] font-medium">{label}</span>
        {chip ? (
          <span
            className={`inline-flex max-w-[18rem] min-w-0 items-center gap-1 truncate text-[11px] text-neutral-400 ${MONO}`}
          >
            <Icon icon={File01Icon} size={11} strokeWidth={1.8} className="shrink-0 opacity-75" />
            <span className="truncate">{chip}</span>
          </span>
        ) : (
          detail && (
            <span className={`max-w-[26rem] min-w-0 truncate text-[11px] text-neutral-400 ${mono ? MONO : ""}`}>
              {detail}
            </span>
          )
        )}
        <Icon
          icon={ArrowDown01Icon}
          size={12}
          strokeWidth={2}
          className={`shrink-0 text-neutral-600 ${open ? "rotate-180" : ""}`}
        />
      </div>
      {children}
    </div>
  );
}

/** DiffView.jsx: path and counts over a hairline, then the lines with their numbers. */
function Diff() {
  const row = "flex leading-[1.55]";
  const num = "w-9 shrink-0 pr-2 text-right tabular-nums text-neutral-400";
  return (
    <div className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-2.5 py-1.5">
        <span className={`min-w-0 flex-1 truncate ${MONO} text-[11px] text-gray-400`}>
          C:\src\checkout-service\src\discount.js
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium tabular-nums">
          <span className="text-emerald-400">+1</span>
          <span className="text-red-400">-1</span>
        </span>
      </div>
      <div className={`${MONO} text-[11px]`}>
        <div className={`${row} text-neutral-400`}>
          <span className={num}>11</span>
          <span className="w-3 shrink-0 text-transparent"> </span>
          <span className="pr-2.5 whitespace-pre">export function applyDiscount(cents, percent) {"{"}</span>
        </div>
        <div className={`${row} bg-red-500/[0.09] text-red-300`}>
          <span className={num}>12</span>
          <span className="w-3 shrink-0 text-red-400">-</span>
          <span className="pr-2.5 whitespace-pre"> return cents * (1 - percent / 100);</span>
        </div>
        <div className={`${row} bg-emerald-500/[0.10] text-emerald-300`}>
          <span className={num}>12</span>
          <span className="w-3 shrink-0 text-emerald-400">+</span>
          <span className="pr-2.5 whitespace-pre"> return Math.round(cents * (100 - percent) / 100);</span>
        </div>
        <div className={`${row} text-neutral-400`}>
          <span className={num}>13</span>
          <span className="w-3 shrink-0 text-transparent"> </span>
          <span className="pr-2.5 whitespace-pre">{"}"}</span>
        </div>
      </div>
    </div>
  );
}

/** ApprovalRequest.jsx's three answers. */
function Choices() {
  const choice =
    "flex min-h-9 w-full items-center gap-2.5 rounded-lg bg-[#27272a]/60 px-2.5 py-2 text-left text-[12px] font-medium text-gray-200";
  const glyph = "flex size-4 shrink-0 items-center justify-center text-neutral-500";
  return (
    <div className="space-y-1.5">
      <div data-allow className={choice}>
        <span className={glyph}>
          <Icon icon={Tick02Icon} size={14} strokeWidth={2.5} />
        </span>
        Allow
      </div>
      <div className={choice}>
        <span className={glyph}>
          <Icon icon={Cancel01Icon} size={13} strokeWidth={2.5} />
        </span>
        Decline
      </div>
      <div className={choice}>
        <span className={glyph}>
          <Icon icon={Edit02Icon} size={13} strokeWidth={2} />
        </span>
        Something else...
      </div>
    </div>
  );
}

function Card({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  return (
    <div
      data-card={name}
      className="overflow-hidden rounded-xl border shadow-sm"
      style={{ background: RAISED, borderColor: CONTROL, display: "none" }}
    >
      <div className="flex h-8 items-center gap-2 border-b px-2.5" style={{ borderColor: CONTROL }}>
        <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
        <span className="shrink-0 text-[11px] font-semibold text-white">{title}</span>
      </div>
      <div className="space-y-2 p-2">
        {children}
        <Choices />
      </div>
    </div>
  );
}

/** TitleBar.jsx's chat tab: the agent's mark, the title, and the spinner or the dot after it. */
function Tab({ title, active, children }: { title: string; active?: boolean; children?: ReactNode }) {
  return (
    <span
      className={`flex min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl px-3 py-2 text-xs font-medium ${
        active ? "max-w-[172px] min-w-[76px] grow-[1.45] text-white" : "max-w-[130px] min-w-[52px] text-gray-400"
      }`}
      style={{ background: active ? CONTROL : RAISED }}
    >
      <span className="relative size-4 shrink-0">
        <StillFace from={VIOLET} to="#C084FC" size={18} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </span>
      <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">{title}</span>
      {children}
    </span>
  );
}

/** A Sidebar.jsx chat row: flush-left title, right-side status indicator. */
function ChatRow({ title, active, children }: { title: string; active?: boolean; children?: ReactNode }) {
  return (
    <div
      className={`flex h-8 shrink-0 items-center gap-2 rounded-[10px] px-2.5 text-[13px] ${active ? "text-white" : "text-gray-400"}`}
      style={active ? { background: "rgb(39 39 42 / 0.85)" } : undefined}
    >
      <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">{title}</span>
      {children}
    </div>
  );
}

/** ModelUsage.jsx: the selected model's 5h plan meter inside the composer top bar. */
function PlanMeter({ used }: { used: number }) {
  return (
    <span className="flex h-5 shrink-0 items-center gap-1.5 px-1.5 text-[11px] leading-none font-medium tabular-nums">
      <span className="text-neutral-400">5h</span>
      <span className="relative h-[3px] w-7 overflow-hidden rounded-full bg-white/[0.09]">
        <span
          data-meter=""
          className="absolute inset-y-0 left-0 rounded-full bg-neutral-300/80"
          style={{ width: `${used}%` }}
        />
      </span>
      <span className="min-w-[1.9em] text-gray-400">
        <span data-meter-text="">{used}</span>%
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */

export function AppMock({ replay = true, frameClassName }: { replay?: boolean; frameClassName?: string } = {}) {
  const frame = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);

  // Fit the full-size window to the column it sits in (CSS container queries handle Frame 0 SSR).
  useLayoutEffect(() => {
    const el = frame.current;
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

  // Defer building the SplitText timeline until the user interacts (on the
  // homepage hero) or after paint (on /desktop with replay), keeping load TBT at 0.
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    let cancelled = false;
    const arm = () => {
      if (!cancelled && el.offsetWidth > 0) setReady(true);
    };
    if (replay) {
      const timer = window.setTimeout(arm, 400);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }
    const events = ["pointermove", "pointerdown", "keydown", "touchstart", "scroll"] as const;
    const wake = () => {
      events.forEach((ev) => window.removeEventListener(ev, wake));
      arm();
    };
    events.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
    return () => {
      cancelled = true;
      events.forEach((ev) => window.removeEventListener(ev, wake));
    };
  }, [replay]);

  useGSAP(
    () => {
      const el = root.current;
      if (!el || !ready || (frame.current?.offsetWidth ?? 0) === 0) return;
      const q = gsap.utils.selector(el);
      const one = (selector: string) => q(selector)[0] as HTMLElement;
      const viewport = one("[data-viewport]");
      const inner = one("[data-inner]");
      const pinned = one("[data-pinned]");
      const steps = q("[data-step]");
      const busy = q("[data-busy]");
      const idle = q("[data-idle]");
      const away = q("[data-away]");
      const back = q("[data-back]");
      const fold = q("[data-fold]");
      const working = one("[data-working]");
      const phrase = one("[data-phrase]");
      const clock = one("[data-clock]");
      const seconds = one("[data-seconds]");
      const context = one("[data-context]");
      const pulse = one("[data-pulse]");
      const meter = one("[data-meter]");
      const meterText = one("[data-meter-text]");
      const stats = one("[data-stats]");
      const toBottom = () => -Math.max(0, inner.scrollHeight - viewport.clientHeight);

      // The finished window: every step in, nothing at work, the other chat done.
      if (prefersReducedMotion()) {
        gsap.set(steps, { display: "", autoAlpha: 1 });
        gsap.set([...busy, ...away, ...fold], { display: "none" });
        gsap.set([...idle, ...back, stats], { display: "", autoAlpha: 1 });
        gsap.set(context, { attr: { "stroke-dasharray": ringFill(31) } });
        gsap.set(inner, { y: toBottom() });
        return;
      }

      gsap.set(steps, { display: "none", autoAlpha: 0 });

      const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out", duration: 0.45 } });

      const follow = (at: string | number = "<") => tl.to(inner, { y: toBottom, duration: 0.5 }, at);

      // The working line's phrase rolls over to the next kind of work.
      const work = (text: string, at: string | number = "<") => {
        tl.set(phrase, { textContent: text }, at);
        tl.fromTo(phrase, { yPercent: 100, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.24 }, "<");
      };

      // The context ring fills a little with every reply (ContextRing.jsx).
      const fill = (percent: number) =>
        tl.to(context, { attr: { "stroke-dasharray": ringFill(percent) }, duration: 0.6, ease: "power2.out" }, "<");

      const show = (name: string, at: string | number = "+=0.35") => {
        const node = q(`[data-step="${name}"]`);
        tl.set(node, { display: "" }, at);
        follow();
        tl.fromTo(node, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0 }, "<");
      };

      // Prose streams in word by word, the way a reply arrives. The hidden
      // copy underneath already holds the space, so nothing reflows.
      const say = (name: string, at: string | number = "+=0.35", context?: number, pace = 0.045) => {
        const node = one(`[data-step="${name}"]`);
        const typed = node.querySelector<HTMLElement>("[data-type]");
        tl.set(node, { display: "", autoAlpha: 1 }, at);
        follow();
        if (context !== undefined) fill(context);
        if (!typed) return;
        const { words } = SplitText.create(typed, { type: "words" });
        gsap.set(words, { autoAlpha: 0 });
        tl.to(words, { autoAlpha: 1, duration: 0.12, stagger: pace, ease: "none" }, "<");
      };

      const cursor = one("[data-cursor]");
      // Pin an approval card above the composer, then a pointer clicks Allow.
      const approve = (card: string) => {
        const node = one(`[data-card="${card}"]`);
        const allow = node.querySelector<HTMLElement>("[data-allow]")!;
        tl.set(node, { display: "" }, "+=0.35");
        tl.fromTo(pinned, { height: 0 }, { height: "auto", duration: 0.5 }, "<");
        tl.to(inner, { y: toBottom, duration: 0.35 }, "<0.3");
        tl.fromTo(node, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0 }, "<0.05");
        const target = () => {
          const r = el.getBoundingClientRect();
          const a = allow.getBoundingClientRect();
          const k = r.width / W;
          return { x: (a.left - r.left) / k + 140, y: (a.top - r.top + a.height / 2) / k };
        };
        tl.fromTo(
          cursor,
          { autoAlpha: 0, x: W * 0.84, y: H * 0.98 },
          { autoAlpha: 1, x: () => target().x, y: () => target().y, duration: 1, ease: "power3.inOut" },
          "+=0.5",
        );
        tl.to(allow, { backgroundColor: "#323236", duration: 0.15 }, "-=0.2");
        tl.to(allow, { scale: 0.985, duration: 0.08 }, "+=0.25").to(allow, { scale: 1, duration: 0.15 });
        tl.to(pinned, { height: 0, duration: 0.4, ease: "power3.inOut" }, "+=0.1");
        tl.to(inner, { y: toBottom, duration: 0.4 }, ">");
        tl.to(node, { autoAlpha: 0, duration: 0.25 }, "<");
        tl.to(cursor, { autoAlpha: 0, y: "+=30", duration: 0.4 }, "<");
        tl.set(node, { display: "none" });
        tl.set(allow, { clearProps: "backgroundColor,transform" });
      };

      // At work: the spinners, the stop button and the queue placeholder.
      tl.set(busy, { display: "" }, 0);
      tl.set(idle, { display: "none" }, 0);
      tl.fromTo(
        fold,
        { width: 0, marginLeft: -8, autoAlpha: 0 },
        { width: 12, marginLeft: 0, autoAlpha: 1, duration: 0.3, ease: "power2.out" },
        0,
      );
      work("Thinking", 0);
      show("user", 0.15);
      say("p1", "+=0.6", 4);
      work("Rummaging around", "+=0.2");
      show("recall", "<0.3");
      say("p2", "+=0.35", 9);
      work("Running commands", "+=0.2");
      approve("run");
      show("run1", "-=0.1");
      say("p3", "+=0.5", 14);
      work("Asking git what happened", "+=0.2");
      show("gitlog", "<0.3");

      // The other chat finishes while this one works: its spinner turns into
      // the dot, and the bell takes the notification.
      tl.set(away, { display: "none" }, "+=0.2");
      tl.set(back, { display: "" }, "<");
      tl.fromTo(back, { scale: 0 }, { scale: 1, duration: 0.3, ease: "back.out(3)" }, "<");

      say("p4", "+=0.3", 18);
      work("Writing code", "+=0.2");
      approve("edit");
      show("edit", "-=0.1");
      say("p5", "+=0.35", 22);
      work("Watching the output", "+=0.2");
      show("run2", "<0.3");
      say("p6", "+=0.6", 26);
      work("Connecting the dots", "+=0.2");
      show("group", "<0.3");
      say("p7", "+=0.5", 31, 0.035);

      // Done: the working line goes, the turn's edits and actions come in
      // under the reply, and the plan meter takes the turn.
      tl.to(working, { autoAlpha: 0, duration: 0.25 }, "+=0.2");
      tl.set(busy, { display: "none" });
      tl.set(idle, { display: "" }, "<");
      tl.to(fold, { width: 0, marginLeft: -8, autoAlpha: 0, duration: 0.35, ease: "power2.inOut" }, "<");
      tl.to(meter, { width: "63%", duration: 0.7, ease: "power2.out" }, "<");
      tl.to(meterText, { textContent: 63, duration: 0.7, snap: { textContent: 1 }, ease: "power2.out" }, "<");
      tl.set(stats, { display: "" }, "<");
      tl.fromTo(stats, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, "<");
      show("changes", "<0.1");
      show("actions", "+=0.15");

      // The elapsed time on the working line, from the third second on, and
      // the header's mark breathing for as long as the turn runs.
      const total = tl.duration();
      tl.fromTo(
        seconds,
        { textContent: 0 },
        { textContent: Math.round(total), duration: total, snap: { textContent: 1 }, ease: "none" },
        0,
      );
      tl.fromTo(clock, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 3);
      const beats = Math.max(2, Math.floor(total) - (Math.floor(total) % 2));
      tl.to(pulse, { opacity: 0.45, duration: total / beats, repeat: beats - 1, yoyo: true, ease: "sine.inOut" }, 0);

      tl.timeScale(1.15);
      const st = ScrollTrigger.create({ trigger: el, start: "top 75%", once: true, onEnter: () => tl.play() });
      if (run > 0) {
        st.kill();
        tl.play();
      }
    },
    { scope: root, dependencies: [run, ready], revertOnUpdate: true },
  );

  const hidden = { display: "none" };

  return (
    <div className="relative w-full">
      {replay && <button
        type="button"
        onClick={() => setRun((r) => r + 1)}
        aria-label="Replay the demo"
        className="absolute -top-11 right-0 z-10 flex h-8 items-center gap-1.5 rounded-full border border-line bg-bg px-3 text-[13px] text-muted transition-colors hover:text-fg"
      >
        <Icon icon={RefreshIcon} size={14} />
        Replay
      </button>}
      <div
        ref={frame}
        className={`mock-stage relative w-full overflow-hidden bg-[#131315] ${frameClassName ?? "rounded-[12px] shadow-[0_40px_120px_-30px_rgb(0_0_0/0.7)] ring-1 ring-white/[0.12]"}`}
        // Sized by CSS rather than by `scale`, so the page below never moves
        // when the script measures the column: a shift there left every
        // scroll trigger further down measured against the old layout.
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <p className="sr-only">
          A replica of the Acestes Agent window: the agent checks its memory, runs the test suite, finds the commit that
          broke it, asks before editing a file, runs the tests again and schedules a nightly check, while another chat
          finishes in its own tab.
        </p>
        <div
          ref={root}
          aria-hidden="true"
          className="mock-scale-1200 absolute top-0 left-0 flex origin-top-left flex-col gap-1.5 overflow-hidden bg-[#131315] p-1.5 font-[family-name:var(--font-app)] text-[14px] text-gray-100 antialiased select-none"
          style={{ width: W, height: H }}
        >
          {/* ---------------- Title bar ---------------- */}
          <div className="relative flex h-12 shrink-0 items-center justify-between">
            {/* macOS traffic lights (main.js: hiddenInset, x 20), drawn over the row */}
            <span className="absolute top-1/2 left-[14px] flex -translate-y-1/2 items-center gap-2">
              <span className="size-3 rounded-full bg-[#ff5f57] ring-[0.5px] ring-black/20 ring-inset" />
              <span className="size-3 rounded-full bg-[#febc2e] ring-[0.5px] ring-black/20 ring-inset" />
              <span className="size-3 rounded-full bg-[#28c840] ring-[0.5px] ring-black/20 ring-inset" />
            </span>
            {/* TitleBar.jsx leaves 80px for the lights on a Mac */}
            <div className="flex h-full min-w-0 flex-1 items-center gap-3 overflow-hidden pl-[74px]">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl text-gray-400">
                <Icon icon={SidebarLeftIcon} size={16} strokeWidth={1.75} />
              </span>
              <span className="-ml-1.5 flex shrink-0 items-center gap-0.5">
                <span className="grid size-8 place-items-center rounded-xl text-gray-400">
                  <Icon icon={ArrowLeft02Icon} size={16} strokeWidth={1.75} />
                </span>
                <span className="grid size-8 place-items-center rounded-xl text-gray-400 opacity-30">
                  <Icon icon={ArrowRight02Icon} size={16} strokeWidth={1.75} />
                </span>
              </span>
              <span
                className="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-gray-400"
                style={{ background: RAISED }}
              >
                <Icon icon={Home01Icon} size={14} strokeWidth={1.5} />
                Home
              </span>
              <span className="-mx-1.5 h-4 w-px shrink-0 bg-white/[0.08]" />
              <div className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-hidden">
                <Tab title={TITLE} active>
                  <span data-busy className="grid size-3 shrink-0 place-items-center" style={hidden}>
                    <Ring />
                  </span>
                </Tab>
                <Tab title={ELSEWHERE}>
                  <span data-away className="grid size-3 shrink-0 place-items-center">
                    <Ring />
                  </span>
                  <span data-back className="grid size-3 shrink-0 place-items-center" style={hidden}>
                    <Dot />
                  </span>
                </Tab>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl text-gray-500">
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </div>
            </div>
            <div className="flex h-full shrink-0 items-center gap-1">
              <span className="grid size-8 place-items-center rounded-xl text-gray-400">
                <Icon icon={SidebarRightIcon} size={16} strokeWidth={1.75} />
              </span>
              <span className="relative mr-1.5 grid size-8 place-items-center rounded-xl text-gray-400">
                <Icon icon={Notification03Icon} size={16} strokeWidth={2} />
                <span
                  data-back
                  className="absolute top-1.5 right-1.5 size-2 rounded-full bg-blue-500 ring-2 ring-black"
                  style={hidden}
                />
              </span>
            </div>
          </div>

          {/* ---------------- Body ---------------- */}
          <div className="flex min-h-0 flex-1 gap-1.5">
            {/* Two-column sidebar: left icon rail + conversations column */}
            <div className="flex w-[268px] shrink-0 flex-row overflow-hidden">
              {/* Left icon rail: agent switcher, inventory icons, vertical footer */}
              <div className="flex w-[46px] shrink-0 flex-col items-center border-r border-white/[0.08] pr-1.5">
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-xl"
                  style={{ background: "rgb(39 39 42 / 0.8)" }}
                >
                  <StillFace from={VIOLET} to="#C084FC" size={22} />
                </span>
                <div className="mt-2 flex flex-col items-center gap-1">
                  {[Layers01Icon, ServerStack03Icon, Calendar03Icon, PlugSocketIcon].map((ic, idx) => (
                    <span key={idx} className="grid size-9 place-items-center rounded-xl text-neutral-400">
                      <Icon icon={ic} size={18} strokeWidth={1.65} />
                    </span>
                  ))}
                  <span className="grid size-9 place-items-center rounded-xl text-neutral-400">
                    <Icon icon={MoreHorizontalIcon} size={18} strokeWidth={1.8} />
                  </span>
                </div>
                <div className="my-2 w-5 border-t border-white/[0.08]" />
                <div className="flex flex-col items-center gap-1">
                  {[BrainIcon, File01Icon].map((ic, idx) => (
                    <span key={idx} className="grid size-9 place-items-center rounded-xl text-neutral-400">
                      <Icon icon={ic} size={18} strokeWidth={1.65} />
                    </span>
                  ))}
                </div>
                <div className="min-h-2 flex-1" />
                <div className="flex shrink-0 flex-col items-center gap-1 pt-2 pb-1">
                  <span className="grid size-8 place-items-center rounded-lg text-gray-400">
                    <Icon icon={Settings01Icon} size={17} strokeWidth={1.75} />
                  </span>
                  <span className="grid size-8 place-items-center rounded-lg text-gray-400">
                    <svg
                      width={17}
                      height={17}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    >
                      <line x1="6.5" y1="19" x2="6.5" y2="14" />
                      <line x1="12" y1="19" x2="12" y2="5.5" />
                      <line x1="17.5" y1="19" x2="17.5" y2="10.5" />
                    </svg>
                  </span>
                  <span
                    className="grid size-8 place-items-center rounded-full text-gray-300"
                    style={{ background: "rgb(39 39 42 / 0.8)" }}
                  >
                    <Icon icon={CircleArrowUp02Icon} size={17} strokeWidth={1.75} />
                  </span>
                </div>
              </div>

              {/* Right column: agent heading, new conversation, recent list */}
              <div className="flex min-w-0 flex-1 flex-col pl-2">
                <div className="mx-1 flex h-9 shrink-0 items-center gap-0.5">
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex h-8 max-w-full items-center gap-1 rounded-lg px-1.5">
                      <span className="truncate text-[15px] leading-5 font-semibold tracking-[-0.015em] text-white">
                        Acestes
                      </span>
                      <Icon icon={ArrowDown01Icon} size={13} strokeWidth={2} className="shrink-0 text-neutral-500" />
                    </span>
                  </div>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
                    <Icon icon={BotIcon} size={15} strokeWidth={1.85} />
                  </span>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full text-gray-400">
                    <Icon icon={Search01Icon} size={15} strokeWidth={2} />
                  </span>
                </div>

                <div className="mt-1 mb-1 flex h-8 w-full shrink-0 items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium text-gray-400">
                  <Icon icon={PencilEdit02Icon} size={15} strokeWidth={1.75} className="shrink-0 text-neutral-400" />
                  <span className="truncate">New conversation</span>
                </div>

                <div
                  className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden pb-4"
                  style={{ maskImage: LIST_FADE, WebkitMaskImage: LIST_FADE }}
                >
                  <div className="mt-1.5 mb-0.5 flex items-center px-2.5 py-1 text-[12px] font-medium text-neutral-400">
                    Recent
                  </div>
                  <ChatRow title={TITLE} active>
                    <span
                      data-fold
                      className="grid h-3 shrink-0 place-items-center overflow-hidden"
                      style={{ width: 0, marginLeft: -8, visibility: "hidden" }}
                    >
                      <Ring />
                    </span>
                  </ChatRow>
                  <ChatRow title={ELSEWHERE}>
                    <span data-away className="grid size-3 shrink-0 place-items-center">
                      <Ring />
                    </span>
                    <span data-back className="grid size-3 shrink-0 place-items-center" style={hidden}>
                      <RowDot />
                    </span>
                  </ChatRow>
                  {CHATS.map((c) => (
                    <ChatRow key={c} title={c} />
                  ))}
                </div>
              </div>
            </div>

            {/* Conversation panel: floating agent header over progressive blur top fade */}
            <div
              className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[18px]"
              style={{ background: RAISED }}
            >
              {/* Progressive blur and deep top fade underneath the floating agent badge */}
              <div className="app-chat-top-veil" aria-hidden="true">
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-1" />
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-2" />
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-3" />
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-4" />
                <div className="app-chat-top-veil-scrim" />
              </div>

              {/* Floating top-center agent emblem and name pill */}
              <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                <span data-pulse className="flex">
                  <LiveFace from={VIOLET} to="#C084FC" size={40} />
                </span>
                <span className="-mt-1 max-w-[14rem] truncate rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[12px] leading-4 font-medium tracking-[-0.01em] text-white">
                  Acestes
                </span>
              </div>

              {/* Top-right three-dots menu holding conversation actions */}
              <div className="absolute top-2.5 right-3 z-20 flex items-center gap-1">
                <span className="grid size-8 place-items-center rounded-full text-gray-400">
                  <Icon icon={MoreHorizontalIcon} size={17} strokeWidth={2} />
                </span>
              </div>

              {/* Transcript area with full-width fade and left-edge conversation rail */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div data-viewport className="app-chat-top-fade relative min-h-0 flex-1 overflow-hidden">
                  <div data-inner className="mx-auto flex w-full max-w-[768px] flex-col gap-3 px-3 pt-24 pb-3">
                    <div data-step="user" className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl rounded-br-md bg-white px-3 py-2 text-[13px] leading-relaxed text-black">
                        The checkout tests started failing after this morning&apos;s merge. Find out why and fix it.
                      </div>
                    </div>

                    <Prose name="p1" animated={replay}>Checking my notes on this service first.</Prose>
                    <ToolRow name="recall" icon={Search01Icon} label="Search" detail="query: checkout-service tests" />
                    <Prose name="p2" animated={replay}>
                      Tests run with <Code>npm test</Code>, and prices here are integer cents. Running the suite.
                    </Prose>
                    <ToolRow name="run1" icon={CommandLineIcon} label="Run" detail="npm test" mono />
                    <Prose name="p3" animated={replay}>
                      Two failures, both in totals: <Code>1799.1</Code> where <Code>1799</Code> was expected. Something
                      is producing fractions of a cent. Looking at what changed this morning.
                    </Prose>
                    <ToolRow
                      name="gitlog"
                      icon={CommandLineIcon}
                      label="Run"
                      detail={'git log -1 -p --format="%h %s (%ar)" -- src/discount.js'}
                      mono
                    />
                    <Prose name="p4" animated={replay}>
                      Found it. <strong className="font-semibold">#212</strong> replaced the rounded integer math with{" "}
                      <Code>cents * (1 - percent / 100)</Code>, which returns fractional cents. Putting the rounding
                      back:
                    </Prose>
                    <ToolRow name="edit" icon={Edit02Icon} label="Edit" chip="discount.js" open>
                      <div className="mt-0.5 mb-1.5 pl-5">
                        <Diff />
                      </div>
                    </ToolRow>
                    {replay && (
                      <>
                        <Prose name="p5">Running the suite again.</Prose>
                        <ToolRow name="run2" icon={CommandLineIcon} label="Run" detail="npm test" mono />
                        <Prose name="p6">All 4 pass. Writing down what this was, so next time I check it first.</Prose>

                        {/* ToolGroup.jsx: back-to-back calls fold into one minimal inline row */}
                        <div data-step="group" className="-mt-1.5 overflow-hidden">
                          <div className="inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-md pr-1.5 pl-2 text-neutral-400">
                            <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                            <span className="shrink-0 text-[11.5px] font-medium">2 tool calls</span>
                            <span className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px] text-neutral-400">
                              <span className="text-neutral-700">·</span>
                              <span className="truncate">2 others</span>
                            </span>
                            <Icon icon={ArrowDown01Icon} size={12} strokeWidth={2} className="shrink-0 text-neutral-600" />
                          </div>
                        </div>

                        <Prose name="p7">
                          <strong className="font-semibold">Fixed.</strong> The checkout suite is green again, 4 of 4.{" "}
                          <strong className="font-semibold">#212</strong> changed <Code>applyDiscount</Code> to fractional
                          math, so $19.99 at 10% off came out as <Code>1799.1</Code> cents. I put the rounding back, noted
                          why in memory, and a nightly job now runs the suite at 02:00.
                        </Prose>

                        {/* TurnFooter.jsx: borderless bubble matching assistant replies */}
                        <div data-step="changes" className="flex flex-col items-start">
                          <div className="w-full max-w-[90%] overflow-hidden rounded-[20px] rounded-bl-md bg-white/[0.055]">
                            <div className="flex items-center gap-2.5 px-3.5 pt-2.5 pb-2">
                              <span className="shrink-0 text-neutral-400">
                                <Icon icon={PlusMinusSquare01Icon} size={16} strokeWidth={1.85} />
                              </span>
                              <div className="flex min-w-0 flex-1 items-baseline gap-2">
                                <span className="truncate text-[13px] font-medium text-white">Edited 1 file</span>
                                <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium tabular-nums">
                                  <span className="text-emerald-400">+1</span>
                                  <span className="text-red-400">-1</span>
                                </span>
                              </div>
                              <span className="flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-neutral-400">
                                Undo
                                <Icon icon={Undo02Icon} size={13} strokeWidth={2} />
                              </span>
                              <span className="flex h-7 shrink-0 items-center rounded-full bg-white/[0.08] px-3 text-[11.5px] font-medium text-gray-100">
                                Review
                              </span>
                            </div>
                            <div className="space-y-0.5 px-1.5 pb-1.5">
                              <div className="flex h-8 items-center gap-2.5 rounded-xl px-2.5">
                                <span className="flex min-w-0 flex-1 items-baseline text-xs">
                                  <span className="min-w-0 truncate text-neutral-400">C:\src\checkout-service\src\</span>
                                  <span className="shrink-0 font-medium text-gray-100">discount.js</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium tabular-nums">
                                  <span className="text-emerald-400">+1</span>
                                  <span className="text-red-400">-1</span>
                                </span>
                                <Icon
                                  icon={ArrowDown01Icon}
                                  size={12}
                                  strokeWidth={2}
                                  className="shrink-0 text-neutral-400"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* TurnActions: copy and branch (speed/cache live in the composer's top bar) */}
                        <div data-step="actions" className="-mt-1.5 flex items-center gap-0.5 pl-1">
                          {[Copy01Icon, GitBranchIcon].map((i, n) => (
                            <span key={n} className="grid size-7 place-items-center rounded-lg text-gray-500">
                              <Icon icon={i} size={15} strokeWidth={1.75} />
                            </span>
                          ))}
                        </div>

                        {/* WorkingIndicator.jsx: the spinner and a phrase for the work in hand */}
                        <div
                          data-busy
                          data-working
                          className="flex h-8 shrink-0 items-center gap-2 px-2.5 text-[11px] text-gray-500"
                          style={hidden}
                        >
                          <Ring />
                          <Phrase />
                          <span data-clock className="text-gray-600 tabular-nums">
                            <span data-seconds>0</span>s
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* ConversationRail.jsx: left-edge turn minimap tick */}
                <div
                  data-step="user"
                  className="pointer-events-none absolute inset-y-0 left-0 z-30 flex items-center select-none"
                >
                  <div className="py-3 pr-3 pl-2.5">
                    <div className="flex flex-col items-start">
                      <span className="flex h-[11px] w-8 items-center justify-start">
                        <span className="block h-[2px] w-[14px] rounded-full bg-neutral-300 opacity-[0.66]" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mx-auto flex w-full max-w-[768px] shrink-0 flex-col">
                {/* Pending approval, pinned above the composer */}
                {replay && (
                  <div data-pinned className="shrink-0 overflow-hidden" style={{ height: 0 }}>
                    <div className="space-y-2 border-t border-white/[0.06] px-3 pt-3 pb-1">
                      <Card name="run" title="Run a command on this computer">
                        <div
                          className={`rounded-lg bg-black/30 px-2.5 py-2 ${MONO} text-[11px] leading-[1.6] text-gray-100`}
                        >
                          npm test
                        </div>
                        <p className="flex items-start gap-1.5 px-0.5 text-[11px] leading-snug text-gray-400">
                          <Icon icon={Alert02Icon} size={13} strokeWidth={2} className="mt-px shrink-0 text-amber-500" />
                          This runs on your own computer, not on a server.
                        </p>
                      </Card>
                      <Card name="edit" title="Edit a file">
                        <div className="overflow-hidden rounded-lg bg-black/30">
                          <Diff />
                        </div>
                      </Card>
                    </div>
                  </div>
                )}

                {/* Composer: nested borderless matte card (outer tray holds mode badge, stats & usage; inner matte card holds input & pill controls) */}
                <div className="relative z-10 shrink-0 px-3 pt-1.5 pb-3">
                  <div
                    className="w-full rounded-[28px] p-1.5"
                    style={{ background: "rgb(39 39 42 / 0.55)" }}
                  >
                    <div className="flex items-center gap-2 px-3 pt-1 pb-1.5 leading-5">
                      <span className="shrink-0 rounded-full bg-violet-500/10 px-2 py-0.5 text-[11px] leading-4 font-medium text-violet-300">
                        Workspace only
                      </span>
                      <div className="ml-auto flex min-w-0 items-center gap-2">
                        <div data-stats className="flex min-w-0 items-center gap-2" style={hidden}>
                          <span className="flex h-5 items-center gap-1 px-1 text-[11px] font-medium text-gray-400 tabular-nums">
                            <Icon icon={DashboardSpeed01Icon} size={12} strokeWidth={1.75} className="shrink-0" />
                            84 tok/s
                          </span>
                          <span className="flex h-5 items-center gap-1 px-1 text-[11px] font-medium text-gray-400 tabular-nums">
                            <Icon icon={Database01Icon} size={12} strokeWidth={1.75} className="shrink-0" />
                            94% cache
                          </span>
                        </div>
                        <PlanMeter used={61} />
                      </div>
                    </div>
                    <div className="relative rounded-[22px]" style={{ background: CONTROL }}>
                      <div className="min-h-[3rem] px-4 pt-3.5 pb-1.5 text-[15px] leading-relaxed text-neutral-500">
                        <span data-idle>Ask about your servers</span>
                        <span data-busy style={hidden}>
                          Queue a follow-up…
                        </span>
                      </div>
                      <div className="flex items-center gap-2 px-3 pt-1 pb-2.5">
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-full text-gray-300"
                          style={{ background: "rgb(50 50 54 / 0.75)" }}
                        >
                          <Icon icon={PlusSignIcon} size={18} strokeWidth={1.9} />
                        </span>
                        <span
                          className="flex h-9 shrink-0 items-center gap-1 rounded-full pr-2 pl-2.5 text-gray-300"
                          style={{ background: "rgb(50 50 54 / 0.75)" }}
                        >
                          <Icon icon={Shield01Icon} size={15} strokeWidth={1.85} />
                          <Icon icon={ArrowDown01Icon} size={12} strokeWidth={2} className="opacity-65" />
                        </span>
                        <div className="ml-auto flex items-center gap-2">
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
                                data-context
                                cx="8"
                                cy="8"
                                r="7"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeDasharray={ringFill(0)}
                                transform="rotate(-90 8 8)"
                              />
                            </svg>
                          </span>
                          <span
                            className="flex h-9 items-center gap-1.5 rounded-full pr-2.5 pl-3 text-[12.5px] text-gray-200"
                            style={{ background: "rgb(50 50 54 / 0.75)" }}
                          >
                            <BrandIcon name="claude" size={13} />
                            <span className="font-medium">Sonnet 5.6</span>
                            <span className="opacity-60">work</span>
                            <span className="opacity-60">Extra high</span>
                            <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                          </span>
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-full text-gray-300"
                            style={{ background: "rgb(50 50 54 / 0.75)" }}
                          >
                            <Icon icon={Mic01Icon} size={16} strokeWidth={1.9} />
                          </span>
                          <span
                            data-idle
                            className="grid size-9 shrink-0 place-items-center rounded-full text-neutral-500"
                            style={{ background: "rgb(50 50 54 / 0.7)" }}
                          >
                            <Icon icon={ArrowUp01Icon} size={17} strokeWidth={2.4} />
                          </span>
                          <span
                            data-busy
                            className="grid size-9 shrink-0 place-items-center rounded-full text-gray-200"
                            style={{ ...hidden, background: HOVER }}
                          >
                            <Icon icon={StopCircleIcon} size={17} strokeWidth={2} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ---------------- Status bar ---------------- */}
          <div
            className="flex h-5 shrink-0 items-center justify-end gap-4 text-[10.5px] leading-none font-medium tabular-nums"
            style={{ margin: "-6px 0 -8px" }}
          >
            <span className="-mr-1.5 flex items-center gap-0.5">
              <span className="flex h-5 items-center gap-2 px-1.5 text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <Icon icon={CpuIcon} size={11} strokeWidth={2} className="text-neutral-500" />
                  <span className="text-gray-300">1.1 GB</span>
                </span>
                <span className="h-2.5 w-px bg-white/10" />
                <span>2 tabs</span>
              </span>
              <span className="grid h-5 w-6 place-items-center text-neutral-500">
                <Icon icon={Coffee02Icon} size={12} strokeWidth={1.8} />
              </span>
            </span>
          </div>

          {/* Pointer */}
          <svg
            data-cursor
            width="20"
            height="20"
            viewBox="0 0 24 24"
            className="pointer-events-none invisible absolute top-0 left-0 z-20 drop-shadow-[0_2px_4px_rgb(0_0_0/0.5)]"
          >
            <path
              d="M4 2.5 20 11l-7.2 1.9L9 20z"
              fill="white"
              stroke="black"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
