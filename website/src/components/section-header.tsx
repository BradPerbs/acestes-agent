"use client";

import { useRef, type ReactNode } from "react";
import { gsap, prefersReducedMotion, SplitText, useGSAP } from "@/lib/gsap";

/**
 * Clean, airy section opener: a soft pill eyebrow, balanced headline whose
 * lines rise cleanly out of a mask, readable subtitle, and optional actions.
 */
export function SectionHeader({
  eyebrow,
  title,
  sub,
  children,
  id,
  align = "center",
  className = "",
}: {
  eyebrow: string;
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
            duration: 1.0,
            ease: "expo.out",
            stagger: 0.08,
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
          stagger: 0.07,
          delay: 0.14,
          clearProps: "transform",
          scrollTrigger: { trigger: h, start: "top 88%", once: true },
        },
      );
    },
    { scope: root },
  );

  const isCenter = align === "center";

  return (
    <div
      ref={root}
      className={`mb-10 flex flex-col sm:mb-14 ${isCenter ? "items-center text-center" : "items-start text-left"} ${className}`}
    >
      <p
        data-sh-fade
        data-reveal
        className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1 text-[12px] font-medium tracking-[0.01em] text-accent capitalize"
      >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
        {eyebrow}
      </p>
      <h2
        id={id}
        data-sh-title
        data-reveal
        className={`mt-5 text-[32px] leading-[1.06] font-medium tracking-[-0.032em] text-balance sm:text-[46px] ${
          isCenter ? "max-w-[780px]" : "max-w-[720px]"
        }`}
      >
        {title}
      </h2>
      {sub && (
        <p
          data-sh-fade
          data-reveal
          className={`mt-4 text-[16px] leading-[1.65] text-pretty text-muted sm:text-[18px] ${
            isCenter ? "max-w-[580px]" : "max-w-[560px]"
          }`}
        >
          {sub}
        </p>
      )}
      {children && (
        <div
          data-sh-fade
          data-reveal
          className={`relative z-10 mt-7 flex flex-wrap items-center gap-3 ${isCenter ? "justify-center" : "justify-start"}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
