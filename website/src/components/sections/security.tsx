"use client";

import { useRef } from "react";
import {
  BrainIcon,
  Clock01Icon,
  ComputerIcon,
  Home01Icon,
  PlugSocketIcon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { Mark } from "../brand";
import { Section } from "../frame";
import { Icon } from "../icon";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";
import { ButtonLink } from "../ui";

/**
 * Last night, across five everyday routines. Time runs from 22:00 to 08:00.
 * At 03:12 a new lead arrives from another timezone, Acestes researches the
 * company, drafts a reply and logs it in Notion without waking anyone, and at
 * 08:00 sends one clean morning brief to your phone.
 */

const GOOD = "#34d399";
const EVENT = "#fbbf24";
const WORK = "#a78bfa";

/** Five-minute slots from 22:00 to 08:00. */
const SLOTS = 120;
const START_MIN = 22 * 60;
const SPAN_MIN = SLOTS * 5;
/** The slots the handled task falls in (03:10 to 03:20). */
const ACTIVE_SLOTS = [62, 63];

const ROWS: { name: string; apps: string; featured?: boolean }[] = [
  { name: "Inbox & leads", apps: "Gmail · Slack", featured: true },
  { name: "Morning briefing", apps: "Calendar · Notion" },
  { name: "Competitor watch", apps: "Web · Docs" },
  { name: "Revenue & metrics", apps: "Stripe · Linear" },
  { name: "Daily sync & notes", apps: "GitHub · Drive" },
];

const HOURS = ["22:00", "00:00", "02:00", "04:00", "06:00", "08:00"];

const LOG: { at: string; text: string; kind: "event" | "work" | "good" }[] = [
  { at: "03:12", text: "New lead arrived from Brightside Health.", kind: "event" },
  { at: "03:13", text: "Researched company, drafted reply and updated Notion.", kind: "work" },
  { at: "03:15", text: "Ready in your inbox. No need to wake you.", kind: "good" },
];

const POINTS: { icon: IconSvgElement; title: string; line: string }[] = [
  {
    icon: Clock01Icon,
    title: "Runs on your schedule",
    line: "Set a time once. Your bots handle morning briefs, inbox triage and reports on their own.",
  },
  {
    icon: PlugSocketIcon,
    title: "Connects to 180+ apps",
    line: "Works with Gmail, Slack, Notion, Linear, GitHub, Stripe, Calendar and any tool you use.",
  },
  {
    icon: ComputerIcon,
    title: "Uses its own computer",
    line: "Opens a real browser, edits files, runs code and builds pages without touching your desktop.",
  },
  {
    icon: BrainIcon,
    title: "Remembers how you work",
    line: "Each bot keeps its own memory, notes and preferences so you never repeat yourself.",
  },
  {
    icon: Shield01Icon,
    title: "You set the rules",
    line: "Run hands-free or ask before key actions. You pick how much freedom each bot gets.",
  },
  {
    icon: Home01Icon,
    title: "Private by design",
    line: "Run locally on your own machine and models, or in the cloud when you want 24/7 uptime.",
  },
];

const at = (p: number) => {
  const m = START_MIN + Math.round(p * SPAN_MIN);
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const slot = (minute: number) => (minute - START_MIN + (minute < START_MIN ? 1440 : 0)) / SPAN_MIN;

function Bars({ featured, lit }: { featured?: boolean; lit?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`flex h-7 gap-px sm:gap-[2px] ${lit ? "absolute inset-0" : ""}`}
      style={lit ? { clipPath: "inset(-2px calc((1 - var(--p, 0)) * 100%) -2px 0)" } : undefined}
    >
      {Array.from({ length: SLOTS }, (_, i) => (
        <span
          key={i}
          className={`flex-1 rounded-[1.5px] ${i % 2 ? "max-sm:hidden" : ""} ${lit ? "" : "bg-fg/[0.07]"}`}
          style={
            lit
              ? featured && ACTIVE_SLOTS.includes(i)
                ? { background: WORK }
                : { background: GOOD, opacity: 0.62 }
              : undefined
          }
        />
      ))}
    </div>
  );
}

function Board() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const q = gsap.utils.selector(el);
      const chip = q("[data-chip]")[0] as HTMLElement;
      const card = q("[data-card]");
      const pin = q("[data-pin]");
      const lines = q("[data-line]");
      const spinner = q("[data-spin]");
      const tick = q("[data-tick]");
      const morning = q("[data-morning]");
      const lit = q("[data-lit]");
      const stateDot = q("[data-state-dot]")[0] as HTMLElement;
      const stateText = q("[data-state-text]")[0] as HTMLElement;
      const sumDot = q("[data-sum-dot]")[0] as HTMLElement;
      const sumText = q("[data-sum-text]")[0] as HTMLElement;

      const time = { p: 0 };
      const apply = () => {
        el.style.setProperty("--p", String(time.p));
        chip.textContent = at(time.p);
      };
      const state = (text: string, color: string) => () => {
        stateText.textContent = text;
        stateText.style.color = color === GOOD ? "" : color;
        stateDot.style.background = color;
      };
      const summary = (text: string, color: string) => () => {
        sumText.textContent = text;
        sumDot.style.background = color;
      };

      if (prefersReducedMotion()) {
        time.p = 1;
        apply();
        gsap.set([...card, ...pin, ...lines, ...tick, ...morning], { autoAlpha: 1 });
        gsap.set(spinner, { autoAlpha: 0 });
        summary("5 routines done", GOOD)();
        return;
      }

      const tl = gsap.timeline({ paused: true, repeat: -1 });
      tl.call(() => {
        time.p = 0;
        apply();
        state("Active", GOOD)();
        summary("On schedule", GOOD)();
      });
      tl.set([...card, ...pin, ...lines, ...tick, ...morning], { autoAlpha: 0 });
      tl.set(spinner, { autoAlpha: 1 });
      tl.set(lit, { autoAlpha: 1 });

      // Night runs smoothly across all routines.
      tl.to(time, { p: slot(3 * 60 + 12), duration: 4.2, ease: "none", onUpdate: apply }, 0.4);

      // 03:12: new lead arrives. Acestes picks it up immediately.
      tl.call(state("New lead", EVENT));
      tl.call(summary("1 task running", WORK), undefined, "<");
      tl.fromTo(pin, { autoAlpha: 0, scaleY: 0 }, { autoAlpha: 1, scaleY: 1, duration: 0.3, ease: "power2.out" }, "<");
      tl.fromTo(card, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" }, "<0.15");
      tl.fromTo(lines[0], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.2");

      // Research, draft reply, update Notion.
      tl.to(time, { p: slot(3 * 60 + 15), duration: 3.2, ease: "none", onUpdate: apply }, ">0.5");
      tl.fromTo(lines[1], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.3");
      tl.call(state("Working", WORK), undefined, "<");
      tl.call(summary("Drafting reply", WORK), undefined, "<");
      tl.to(spinner, { rotation: "+=720", duration: 2.2, ease: "none" }, "<");
      tl.to(spinner, { autoAlpha: 0, duration: 0.15 }, ">-0.1");
      tl.to(tick, { autoAlpha: 1, duration: 0.15 }, "<");
      tl.fromTo(lines[2], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, ">0.1");
      tl.call(state("Ready", GOOD), undefined, "<");
      tl.call(summary("On schedule", GOOD), undefined, "<");

      // The rest of the night, then one clean morning brief.
      tl.to(time, { p: 1, duration: 3.6, ease: "none", onUpdate: apply }, ">0.8");
      tl.fromTo(morning, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" }, ">0.1");
      tl.call(summary("5 routines done", GOOD), undefined, "<");

      // Hold, then fade out for the next cycle.
      tl.to([...card, ...pin, ...morning, ...lit], { autoAlpha: 0, duration: 0.5 }, "+=4");

      const st = ScrollTrigger.create({
        trigger: el,
        start: "top 75%",
        end: "bottom 10%",
        onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
      });
      if (st.isActive) tl.play();
    },
    { scope: root },
  );

  const eventLeft = `${((ACTIVE_SLOTS[0] + 1) / SLOTS) * 100}%`;

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div ref={root} className="overflow-hidden rounded-2xl border border-line bg-panel/40" style={{ ["--p" as string]: 0 }}>
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-7">
          <p className="text-[14.5px]">
            <span className="font-medium">Last night</span>
            <span className="text-subtle"> · {ROWS.length} routines</span>
          </p>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-bg px-3 py-1 text-[12.5px]">
            <span data-sum-dot className="size-1.5 rounded-full" style={{ background: GOOD }} />
            <span data-sum-text>On schedule</span>
          </span>
        </div>

        {/* Board */}
        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 px-4 pt-11 pb-4 sm:grid-cols-[170px_minmax(0,1fr)_104px] sm:gap-x-6 sm:px-7">
          {/* Names */}
          <ul>
            {ROWS.map((r) => (
              <li key={r.name} className="flex h-12 flex-col justify-center">
                <span className="truncate text-[12.5px] font-medium sm:text-[14px]">{r.name}</span>
                <span className="hidden truncate font-sans text-[12px] text-subtle sm:block">{r.apps}</span>
              </li>
            ))}
          </ul>

          {/* Bars, the clock and the note */}
          <div className="relative">
            <ul>
              {ROWS.map((r) => (
                <li key={r.name} className="relative flex h-12 items-center">
                  <div className="relative w-full">
                    <Bars />
                    <div data-lit className="absolute inset-0">
                      <Bars lit featured={r.featured} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Hours */}
            <div className="relative mt-2 h-4 font-mono text-[10.5px] text-subtle sm:text-[11px]">
              {HOURS.map((h, i) => (
                <span
                  key={h}
                  className={`absolute top-0 ${i === 0 ? "" : i === HOURS.length - 1 ? "-translate-x-full" : "-translate-x-1/2"} ${i !== 0 && i !== 2 && i !== HOURS.length - 1 ? "hidden sm:inline" : ""}`}
                  style={{ left: `${(i / (HOURS.length - 1)) * 100}%` }}
                >
                  {h}
                </span>
              ))}
            </div>

            {/* The clock */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 bottom-5 w-px bg-fg/50"
              style={{ left: "calc(var(--p) * 100%)" }}
            >
              <span
                data-chip
                className="absolute -top-0.5 left-0 rounded-md bg-fg px-1.5 py-0.5 font-mono text-[11px] font-medium text-bg tabular-nums"
                style={{ transform: "translateX(calc(var(--p) * -100%))" }}
              >
                22:00
              </span>
            </div>

            {/* From the event down to the note */}
            <span
              data-pin
              aria-hidden="true"
              className="pointer-events-none absolute top-[38px] hidden h-[34px] w-px origin-top sm:block"
              style={{ left: eventLeft, background: WORK, opacity: 0 }}
            />

            {/* The note */}
            <div
              data-card
              className="relative z-10 mt-5 rounded-xl max-sm:-ml-[100px] border border-line bg-bg p-4 shadow-[0_18px_50px_-18px_rgb(0_0_0/0.55)] sm:absolute sm:top-[72px] sm:left-[calc(var(--event)-12px)] sm:mt-0 sm:w-[min(400px,calc(47.5%+12px))]"
              style={{ opacity: 0, ["--event" as string]: eventLeft }}
            >
              <div className="flex items-center gap-2">
                <Mark size={20} />
                <span className="text-[13.5px] font-medium">Acestes</span>
              </div>
              <ol className="mt-3 space-y-2">
                {LOG.map((l) => (
                  <li key={l.at} data-line className="grid grid-cols-[38px_14px_minmax(0,1fr)] items-start gap-x-2 text-[13.5px] leading-snug">
                    <span className="pt-px font-mono text-[11.5px] text-subtle tabular-nums">{l.at}</span>
                    <span className="relative mt-[3px] grid size-3.5 place-items-center">
                      {l.kind === "event" ? (
                        <span className="size-2 rounded-full" style={{ background: EVENT }} />
                      ) : l.kind === "work" ? (
                        <>
                          <span
                            data-spin
                            className="absolute inset-0 rounded-full border-[1.5px] border-current border-t-transparent"
                            style={{ color: WORK }}
                          />
                          <svg data-tick viewBox="0 0 14 14" className="absolute inset-0 size-3.5" style={{ color: GOOD, opacity: 0 }}>
                            <path d="M3 7.2 5.8 10 11 4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </>
                      ) : (
                        <span className="size-2 rounded-full" style={{ background: GOOD }} />
                      )}
                    </span>
                    <span className={l.kind === "good" ? "text-fg" : "text-muted"}>{l.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* State */}
          <ul className="hidden sm:block">
            {ROWS.map((r) => (
              <li key={r.name} className="flex h-12 items-center justify-end gap-2 text-[13px] text-muted">
                <span {...(r.featured ? { "data-state-dot": "" } : {})} className="size-1.5 rounded-full" style={{ background: GOOD }} />
                <span {...(r.featured ? { "data-state-text": "" } : {})}>Active</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Morning */}
        <div className="border-t border-line px-4 py-3.5 sm:px-7">
          <p data-morning className="flex items-center gap-2.5 text-[13.5px] text-muted" style={{ opacity: 0 }}>
            <span className="font-mono text-[11.5px] text-subtle tabular-nums">08:00</span>
            <span>
              Morning brief sent to your phone: <span className="text-fg">5 routines done, 1 lead ready to review.</span>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

export function Security() {
  return (
    <Section id="security" label="Routines">
      <SectionHeader
        eyebrow="routines"
        title="Works on your schedule."
        sub="Set a routine once. Your bots run every day and send you what matters."
        className="border-b border-line"
      >
        <ButtonLink href="/connectors" variant="outline" arrow>
          Browse connectors
        </ButtonLink>
      </SectionHeader>

      <Board />

      <Reveal className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-3" stagger={0.06} y={16}>
        {POINTS.map((p) => (
          <div key={p.title} data-r className="bg-bg px-5 py-7 sm:px-8 sm:py-8">
            <span className="grid size-9 place-items-center rounded-xl border border-line text-fg">
              <Icon icon={p.icon} size={18} strokeWidth={1.7} />
            </span>
            <h3 className="mt-4 text-[17px] font-medium tracking-[-0.01em]">{p.title}</h3>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{p.line}</p>
          </div>
        ))}
      </Reveal>
    </Section>
  );
}
