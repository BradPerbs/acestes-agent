"use client";

import { useRef } from "react";
import { ArrowRight01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { site } from "@/lib/site";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { FaceGlyph } from "../brand";
import { Icon } from "../icon";
import { Reveal } from "../reveal";

const SEATS = 32;
const KEPT = 21;

const figures = [
  { value: "24/7", label: "at the desk" },
  { value: "0", label: "resignations" },
  { value: "1", label: "human to sign off" },
];

function Seats() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const people = gsap.utils.toArray<HTMLElement>("[data-person]", el);
      const agents = gsap.utils.toArray<HTMLElement>("[data-agent]", el);
      const kept = el.querySelector<HTMLElement>("[data-kept]");
      const keptGlyph = el.querySelector<HTMLElement>("[data-kept-glyph]");

      const last = () => {
        gsap.set(kept, { borderColor: "rgb(185 150 255 / 0.65)" });
        gsap.set(keptGlyph, { color: "#ffffff" });
      };

      if (prefersReducedMotion()) {
        gsap.set(people, { autoAlpha: 0 });
        gsap.set(agents, { autoAlpha: 1 });
        last();
        return;
      }

      gsap.set(agents, { autoAlpha: 0, scale: 0.6 });

      const tl = gsap.timeline({ paused: true });
      const order = gsap.utils.shuffle(people.map((_, i) => i));
      order.forEach((i, n) => {
        const at = 0.3 + n * 0.08;
        tl.to(people[i], { autoAlpha: 0, scale: 0.6, duration: 0.22, ease: "power2.in" }, at);
        tl.to(agents[i], { autoAlpha: 1, scale: 1, duration: 0.4, ease: "back.out(2)" }, at + 0.14);
      });
      tl.to(kept, { borderColor: "rgb(185 150 255 / 0.65)", duration: 0.6, ease: "power2.out" }, "+=0.2");
      tl.to(keptGlyph, { color: "#ffffff", duration: 0.6, ease: "power2.out" }, "<");

      ScrollTrigger.create({ trigger: el, start: "top 80%", once: true, onEnter: () => tl.play() });
    },
    { scope: root },
  );

  return (
    <div ref={root} aria-hidden="true" className="grid grid-cols-8 gap-2">
      {Array.from({ length: SEATS }, (_, i) =>
        i === KEPT ? (
          <span
            key={i}
            data-kept
            className="relative grid aspect-square place-items-center rounded-xl border border-white/10 bg-white/[0.03]"
          >
            <span data-kept-glyph className="text-white/35">
              <Icon icon={UserIcon} size={16} strokeWidth={1.6} />
            </span>
          </span>
        ) : (
          <span
            key={i}
            className="relative grid aspect-square place-items-center rounded-xl border border-white/10 bg-white/[0.03]"
          >
            <span data-person className="absolute inset-0 grid place-items-center text-white/35">
              <Icon icon={UserIcon} size={16} strokeWidth={1.6} />
            </span>
            <span data-agent className="absolute inset-0 grid place-items-center">
              <FaceGlyph size={18} color="rgb(255 255 255 / 0.8)" />
            </span>
          </span>
        ),
      )}
    </div>
  );
}

export function Succession() {
  return (
    <div id="succession" className="mt-6 scroll-mt-24">
      <div className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#070709] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 size-[420px] rounded-full bg-[#7c3aed]/[0.12] blur-[120px]"
        />
        <div className="relative grid gap-12 p-7 sm:p-12 lg:grid-cols-12 lg:gap-10">
          <Reveal className="lg:col-span-7">
            <p
              data-r
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 text-[12px] font-medium text-[#d8c4ff]"
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#b996ff]" />
              Acestes Succession · An idea
            </p>
            <h2
              data-r
              className="mt-5 max-w-[600px] text-[36px] leading-[1.04] font-medium tracking-[-0.035em] text-balance sm:text-[50px]"
            >
              Every role has a successor now.
            </h2>
            <p data-r className="mt-5 max-w-[580px] text-[15.5px] leading-[1.68] text-white/65 sm:text-[16.5px]">
              From the front desk to the top floor. The idea is to study how a person works, what they decide and how
              they answer, then build the agent that takes their seat: a receptionist that never logs off, an analyst on
              every shift, or a cloud twin answering the whole company at once. The people who stay approve, decide and
              sign off.
            </p>
            <div data-r className="mt-8 grid max-w-[540px] grid-cols-3 gap-3">
              {figures.map((f) => (
                <div key={f.label} className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 sm:px-5">
                  <p className="text-[26px] leading-none font-medium tracking-[-0.03em] tabular-nums sm:text-[32px]">
                    {f.value}
                  </p>
                  <p className="mt-2 text-[12.5px] leading-snug text-white/55">{f.label}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <div className="flex flex-col justify-between lg:col-span-5">
            <Seats />
            <Reveal className="mt-8">
              <p data-r className="text-[26px] leading-[1.12] font-medium tracking-[-0.025em] sm:text-[30px]">
                An idea, not a price list.
              </p>
              <p data-r className="mt-3 max-w-[440px] text-[14.5px] leading-relaxed text-white/65">
                Nothing here is for sale yet. Each successor would be bespoke: built from the person it replaces, on
                your infrastructure, on the agent accounts you already pay for.
              </p>
              <div data-r className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <a
                  href={site.succession}
                  data-press
                  className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[14.5px] font-medium tracking-[-0.01em] text-[#0d0818] transition-colors duration-200 hover:bg-white/90"
                >
                  Get in touch
                </a>
                <a
                  href="/security"
                  data-hover
                  className="group/g inline-flex items-center gap-1.5 text-[14.5px] font-medium text-white/75 transition-colors hover:text-white"
                >
                  Read the guardrails
                  <Icon icon={ArrowRight01Icon} size={16} strokeWidth={2} nudge="x" />
                </a>
              </div>
              <p data-r className="mt-7 border-t border-white/10 pt-4 text-[13px] leading-relaxed text-white/45">
                Successors still ask before anything irreversible. Make sure someone is left to answer.
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  );
}
