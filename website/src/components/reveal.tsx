import { useRef, type ElementType, type ReactNode } from "react";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";

export function Reveal({
  children,
  className = "",
  as: Tag = "div",
  stagger = 0.07,
  y = 18,
  start = "top 88%",
  id,
  draw = false,
}: {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  stagger?: number | gsap.StaggerVars;
  y?: number;
  start?: string;
  id?: string;
  draw?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const items = gsap.utils.toArray<HTMLElement>("[data-r]", el);
      if (!items.length) return;

      if (prefersReducedMotion()) {
        gsap.set(items, { autoAlpha: 1, clearProps: "visibility" });
        return;
      }

      const inViewNow = el.getBoundingClientRect().top < window.innerHeight * 0.96;
      const tl = gsap.timeline(
        inViewNow ? undefined : { scrollTrigger: { trigger: el, start, once: true } },
      );

      tl.fromTo(
        items,
        { autoAlpha: 0, y },
        { autoAlpha: 1, y: 0, duration: 0.9, ease: "expo.out", stagger, clearProps: "transform" },
      );

      if (draw) {
        const strokes = el.querySelectorAll(
          "[data-draw] path, [data-draw] circle, [data-draw] rect, [data-draw] line, [data-draw] polyline",
        );
        if (strokes.length) {
          tl.fromTo(
            strokes,
            { drawSVG: "0%" },
            { drawSVG: "100%", duration: 1.3, ease: "power2.inOut", stagger: 0.02 },
            0.12,
          );
        }
      }

      ScrollTrigger.refresh();
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} id={id} className={className}>
      {children}
    </Tag>
  );
}
