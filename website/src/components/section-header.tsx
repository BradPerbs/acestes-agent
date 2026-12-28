"use client";

import { useRef, type ReactNode } from "react";
import { gsap, prefersReducedMotion, SplitText, useGSAP } from "@/lib/gsap";

/**
 * Clean editorial section opener aligned with agently.dev and Acestes Cloud:
 * large display title, concise muted subtitle, and optional actions.
 */
export function SectionHeader({
  eyebrow: _eyebrow,
  title,
  sub,
  children,
  id,
  align = "center",
  className = "",
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
  id?: string;
  align?: "center" | "left";
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      const h = el?.querySelector<HTMLElement>("[data-sh-title]");
      const rest = gsap.utils.toArray<HTMLElement>("[data-sh-fade]", el);
      if (!el || !h) return;
      if (prefersReducedMotion()) {
        gsap.set([h, ...rest], { autoAlpha: 1 });
        return;
      }
      gsap.set(h, { autoAlpha: 1 });
      SplitText.create(h, {
        type: "lines",
        mask: "lines",
        linesClass: "split-line",
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 108,
            duration: 1,
            ease: "expo.out",
            stagger: 0.07,
            scrollTrigger: { trigger: h, start: "top 88%", once: true },
          }),
      });
      gsap.fromTo(
        rest,
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.85,
          ease: "expo.out",
          stagger: 0.08,
          delay: 0.16,
          clearProps: "transform",
          scrollTrigger: { trigger: h, start: "top 88%", once: true },
        },
      );
    },
    { scope: root },
  );

  const centered = align === "center";

  return (
    <div
      ref={root}
      className={`flex flex-col pb-10 sm:pb-14 ${centered ? "items-center text-center" : "items-start text-left"} ${className}`}
    >
      <h2
        id={id}
        data-sh-title
        data-reveal
        className={`max-w-[860px] font-display text-[36px] leading-[1.04] font-medium tracking-[-0.035em] text-balance text-fg sm:text-[52px]`}
      >
        {title}
      </h2>
      {sub && (
        <p
          data-sh-fade
          data-reveal
          className={`mt-4 max-w-[640px] text-[16.5px] leading-relaxed text-pretty text-muted sm:text-[18.5px]`}
        >
          {sub}
        </p>
      )}
      {children && (
        <div data-sh-fade data-reveal className="relative z-10 mt-7 flex flex-wrap items-center gap-3">
          {children}
        </div>
      )}
    </div>
  );
}
