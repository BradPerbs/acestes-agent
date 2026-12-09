"use client";

import { useRef } from "react";
import {
  Clock01Icon,
  Home01Icon,
  PlugSocketIcon,
  Search01Icon,
  ServerStack03Icon,
  Wrench01Icon,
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
 * Last night, on an uptime board. Time runs from 22:00 to 08:00 across five
 * servers. At 03:12 the shop website goes down, Acestes notes why, fixes it
 * and has it back by 03:16 without waking anyone, and in the morning there is
 * one line of summary. Under it, what it does for you, one line each.
 */

const GOOD = "#34d399";
const BAD = "#f87171";
const FIX = "#a78bfa";

/** Five-minute slots from 22:00 to 08:00. */
const SLOTS = 120;
const START_MIN = 22 * 60;
const SPAN_MIN = SLOTS * 5;
/** The slots the outage falls in (03:10 to 03:20). */
const DOWN = [62, 63];

const ROWS: { name: string; host: string; down?: boolean }[] = [
  { name: "Shop website", host: "shop.example.com", down: true },
  { name: "Database", host: "db-1" },
  { name: "Email", host: "mail-1" },
  { name: "Nightly backup", host: "backup-1" },
  { name: "Office files", host: "nas" },
];

const HOURS = ["22:00", "00:00", "02:00", "04:00", "06:00", "08:00"];

const LOG: { at: string; text: string; kind: "bad" | "fix" | "good" }[] = [
  { at: "03:12", text: "The shop website is down. Its disk is full.", kind: "bad" },
  { at: "03:13", text: "Clearing 14 GB of old logs and restarting it.", kind: "fix" },
  { at: "03:16", text: "It's back up. No need to wake you.", kind: "good" },
];

const POINTS: { icon: IconSvgElement; title: string; line: string }[] = [
  { icon: ServerStack03Icon, title: "Checks every server at once", line: "You only hear about the ones that need you." },
  { icon: Search01Icon, title: "Finds out what broke", line: "Reads the logs and tells you why, in plain words." },
  { icon: Wrench01Icon, title: "Fixes it for you", line: "Shows you what it will run, or just runs it if you let it." },
  { icon: Clock01Icon, title: "Watches while you sleep", line: "Checks on a schedule and pings you when something changes." },
  { icon: PlugSocketIcon, title: "Reaches any machine", line: "Even the old switch in the rack or the box behind another server." },
  { icon: Home01Icon, title: "Keeps your data at home", line: "Run it on your own AI model and nothing leaves your network." },
];

const at = (p: number) => {
  const m = START_MIN + Math.round(p * SPAN_MIN);
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const slot = (minute: number) => (minute - START_MIN + (minute < START_MIN ? 1440 : 0)) / SPAN_MIN;

function Bars({ down, lit }: { down?: boolean; lit?: boolean }) {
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
          style={lit ? (down && DOWN.includes(i) ? { background: BAD } : { background: GOOD, opacity: 0.62 }) : undefined}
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
        summary("All running", GOOD)();
        return;
      }

      const tl = gsap.timeline({ paused: true, repeat: -1 });
      tl.call(() => {
        time.p = 0;
        apply();
        state("Running", GOOD)();
        summary("Watching", GOOD)();
      });
      tl.set([...card, ...pin, ...lines, ...tick, ...morning], { autoAlpha: 0 });
      tl.set(spinner, { autoAlpha: 1 });
      tl.set(lit, { autoAlpha: 1 });

      // Night falls; everything runs.
      tl.to(time, { p: slot(3 * 60 + 12), duration: 4.2, ease: "none", onUpdate: apply }, 0.4);

      // 03:12: down. Acestes notes why and starts on it.
      tl.call(state("Down", BAD));
      tl.call(summary("1 down", BAD), undefined, "<");
      tl.fromTo(pin, { autoAlpha: 0, scaleY: 0 }, { autoAlpha: 1, scaleY: 1, duration: 0.3, ease: "power2.out" }, "<");
      tl.fromTo(card, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" }, "<0.15");
      tl.fromTo(lines[0], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.2");

      // The fix, while the clock creeps on to 03:16.
      tl.to(time, { p: slot(3 * 60 + 16), duration: 3.2, ease: "none", onUpdate: apply }, ">0.5");
      tl.fromTo(lines[1], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, "<0.3");
      tl.call(state("Fixing", FIX), undefined, "<");
      tl.call(summary("Fixing", FIX), undefined, "<");
      tl.to(spinner, { rotation: "+=720", duration: 2.2, ease: "none" }, "<");
      tl.to(spinner, { autoAlpha: 0, duration: 0.15 }, ">-0.1");
      tl.to(tick, { autoAlpha: 1, duration: 0.15 }, "<");
      tl.fromTo(lines[2], { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35 }, ">0.1");
      tl.call(state("Running", GOOD), undefined, "<");
      tl.call(summary("All running", GOOD), undefined, "<");

      // The rest of the night, then one line in the morning.
      tl.to(time, { p: 1, duration: 3.6, ease: "none", onUpdate: apply }, ">0.8");
      tl.fromTo(morning, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" }, ">0.1");
      tl.call(summary("1 fixed overnight", GOOD), undefined, "<");

      // Hold, then fade out for the next night.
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

  const downLeft = `${((DOWN[0] + 1) / SLOTS) * 100}%`;

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div ref={root} className="overflow-hidden rounded-2xl border border-line bg-panel/40" style={{ ["--p" as string]: 0 }}>
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-7">
          <p className="text-[14.5px]">
            <span className="font-medium">Last night</span>
            <span className="text-subtle"> · {ROWS.length} servers</span>
          </p>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-bg px-3 py-1 text-[12.5px]">
            <span data-sum-dot className="size-1.5 rounded-full" style={{ background: GOOD }} />
            <span data-sum-text>Watching</span>
          </span>
        </div>

        {/* Board */}
        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 px-4 pt-11 pb-4 sm:grid-cols-[170px_minmax(0,1fr)_104px] sm:gap-x-6 sm:px-7">
          {/* Names */}
          <ul>
            {ROWS.map((r) => (
              <li key={r.name} className="flex h-12 flex-col justify-center">
                <span className="truncate text-[12.5px] font-medium sm:text-[14px]">{r.name}</span>
                <span className="hidden truncate font-mono text-[11.5px] text-subtle sm:block">{r.host}</span>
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
                      <Bars lit down={r.down} />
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

            {/* From the outage down to the note */}
            <span
              data-pin
              aria-hidden="true"
              className="pointer-events-none absolute top-[38px] hidden h-[34px] w-px origin-top sm:block"
              style={{ left: downLeft, background: BAD, opacity: 0 }}
            />

            {/* The note */}
            <div
              data-card
              className="relative z-10 mt-5 rounded-xl max-sm:-ml-[100px] border border-line bg-bg p-4 shadow-[0_18px_50px_-18px_rgb(0_0_0/0.55)] sm:absolute sm:top-[72px] sm:left-[calc(var(--down)-12px)] sm:mt-0 sm:w-[min(400px,calc(47.5%+12px))]"
              style={{ opacity: 0, ["--down" as string]: downLeft }}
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
                      {l.kind === "bad" ? (
                        <span className="size-2 rounded-full" style={{ background: BAD }} />
                      ) : l.kind === "fix" ? (
                        <>
                          <span
                            data-spin
                            className="absolute inset-0 rounded-full border-[1.5px] border-current border-t-transparent"
                            style={{ color: FIX }}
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
                <span {...(r.down ? { "data-state-dot": "" } : {})} className="size-1.5 rounded-full" style={{ background: GOOD }} />
                <span {...(r.down ? { "data-state-text": "" } : {})}>Running</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Morning */}
        <div className="border-t border-line px-4 py-3.5 sm:px-7">
          <p data-morning className="flex items-center gap-2.5 text-[13.5px] text-muted" style={{ opacity: 0 }}>
            <span className="font-mono text-[11.5px] text-subtle tabular-nums">08:00</span>
            <span>
              Morning summary sent to your phone: <span className="text-fg">everything is running, one fix overnight.</span>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

export function Security() {
  return (
    <Section id="security" label="Servers">
      <SectionHeader
        eyebrow="servers"
        title="Keeps your servers running."
        sub="It checks them, finds what is wrong and fixes it."
        className="border-b border-line"
      >
        <ButtonLink href="/security" variant="outline" arrow>
          How it stays safe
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
