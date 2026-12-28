/**
 * Global GSAP motion controller for static Astro markup:
 * - [data-reveal-group]: scroll-triggered stagger reveal of [data-r] children
 *   (optional data-y, data-stagger, data-start, data-draw="true")
 * - [data-hover] + [data-nudge="x|y"]: crisp pointer/focus nudge
 * - [data-press]: tactile button press micro-scale
 *
 * GSAP is imported dynamically only when static [data-reveal-group] elements
 * exist on the page or once the user interacts, keeping pages without static
 * reveal groups free of eager GSAP execution during initial load.
 */
async function initAstroMotion() {
  const { gsap, prefersReducedMotion, ScrollTrigger } = await import("@/lib/gsap");
  const reduced = prefersReducedMotion();

  // 1. Scroll reveals for static Astro sections (zero React hydration needed)
  document.querySelectorAll<HTMLElement>("[data-reveal-group]").forEach((group) => {
    if (group.dataset.motionBound === "1") return;
    group.dataset.motionBound = "1";

    const items = gsap.utils.toArray<HTMLElement>("[data-r]", group);
    if (!items.length) return;

    if (reduced) {
      gsap.set(items, { autoAlpha: 1, clearProps: "visibility" });
      return;
    }

    const y = Number(group.dataset.y ?? 18);
    const stagger = Number(group.dataset.stagger ?? 0.07);
    const start = group.dataset.start || "top 88%";
    const draw = group.dataset.draw === "true";

    const inViewNow = group.getBoundingClientRect().top < window.innerHeight * 0.96;
    const tl = gsap.timeline(
      inViewNow ? undefined : { scrollTrigger: { trigger: group, start, once: true } },
    );

    tl.fromTo(
      items,
      { autoAlpha: 0, y },
      { autoAlpha: 1, y: 0, duration: 0.9, ease: "expo.out", stagger, clearProps: "transform" },
    );

    if (draw) {
      const strokes = group.querySelectorAll(
        "[data-draw] path, [data-draw] circle, [data-draw] rect, [data-draw] line, [data-draw] polyline",
      );
      if (strokes.length) {
        tl.fromTo(
          strokes,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 1.25, ease: "power2.inOut", stagger: 0.02 },
          0.12,
        );
      }
    }
  });

  // Safety fallback: any standalone [data-r] outside a reveal group becomes visible
  if (reduced) {
    document.querySelectorAll<HTMLElement>("[data-reveal], [data-r]").forEach((el) => {
      el.style.visibility = "visible";
      el.style.opacity = "1";
    });
    return;
  }

  // 2. Delegated hover nudge & tactile press
  if (document.documentElement.dataset.fxBound === "1") {
    ScrollTrigger.refresh();
    return;
  }
  document.documentElement.dataset.fxBound = "1";

  const nudge = (group: Element, on: boolean) => {
    group.querySelectorAll<HTMLElement>("[data-nudge]").forEach((n) => {
      const axis = n.dataset.nudge === "y" ? "y" : "x";
      gsap.to(n, {
        [axis]: on ? 2 : 0,
        duration: on ? 0.35 : 0.5,
        ease: on ? "power3.out" : "expo.out",
        overwrite: "auto",
      });
    });
  };

  document.addEventListener("pointerover", (e) => {
    const group = (e.target as Element | null)?.closest?.("[data-hover]");
    const from = (e as PointerEvent).relatedTarget as Node | null;
    if (group && !(from && group.contains(from))) nudge(group, true);
  });

  document.addEventListener("pointerout", (e) => {
    const group = (e.target as Element | null)?.closest?.("[data-hover]");
    const to = (e as PointerEvent).relatedTarget as Node | null;
    if (group && !(to && group.contains(to))) nudge(group, false);
  });

  document.addEventListener("focusin", (e) => {
    const group = (e.target as Element | null)?.closest?.("[data-hover]");
    const from = (e as FocusEvent).relatedTarget as Node | null;
    if (group && !(from && group.contains(from))) nudge(group, true);
  });

  document.addEventListener("focusout", (e) => {
    const group = (e.target as Element | null)?.closest?.("[data-hover]");
    const to = (e as FocusEvent).relatedTarget as Node | null;
    if (group && !(to && group.contains(to))) nudge(group, false);
  });

  let pressed: HTMLElement | null = null;
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pressed = (e.target as Element | null)?.closest?.<HTMLElement>("[data-press]") ?? null;
    if (pressed) gsap.to(pressed, { scale: 0.98, duration: 0.12, ease: "power2.out", overwrite: "auto" });
  });

  const release = () => {
    if (!pressed) return;
    gsap.to(pressed, { scale: 1, duration: 0.45, ease: "expo.out", overwrite: "auto", clearProps: "transform" });
    pressed = null;
  };
  document.addEventListener("pointerup", release);
  document.addEventListener("pointercancel", release);
  document.addEventListener("dragstart", release);

  // Refresh ScrollTrigger after web fonts finish loading
  document.fonts?.ready?.then(() => ScrollTrigger.refresh());
}

/**
 * Tactile overhead light-catching rim and pointer-tracking specular sheen
 * on every .matte-card and .matte-card-interactive across the site.
 */
function initMatteCardLighting() {
  if (document.documentElement.dataset.cardLightBound === "1") return;
  document.documentElement.dataset.cardLightBound = "1";
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;

  // Pointer-tracking subtle specular highlight inside cards
  document.addEventListener(
    "pointermove",
    (e) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>(".matte-card, .matte-card-interactive");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${(e.clientX - r.left).toFixed(1)}px`);
      card.style.setProperty("--my", `${(e.clientY - r.top).toFixed(1)}px`);
    },
    { passive: true },
  );

  // Scroll-linked overhead lamp illumination on visible cards' top edges
  let raf = 0;
  const updateRim = () => {
    raf = 0;
    const vh = window.innerHeight || 900;
    const cards = document.querySelectorAll<HTMLElement>(".matte-card, .matte-card-interactive");
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const r = card.getBoundingClientRect();
      if (r.bottom < -40 || r.top > vh + 40) continue;
      // Peak illumination as the card's top edge glides through the upper-middle light zone
      const norm = 1 - Math.min(1, Math.abs(r.top - vh * 0.24) / (vh * 0.56));
      const lit = Math.max(0, norm * norm);
      card.style.setProperty("--lit", lit.toFixed(3));
    }
  };

  const schedule = () => {
    if (!raf) raf = window.requestAnimationFrame(updateRim);
  };

  schedule();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
}

function boot() {
  initMatteCardLighting();
  if (document.querySelector("[data-reveal-group]")) {
    void initAstroMotion();
    return;
  }
  let started = false;
  const wake = () => {
    if (started) return;
    started = true;
    events.forEach((ev) => window.removeEventListener(ev, wake));
    void initAstroMotion();
  };
  const events = ["pointermove", "pointerdown", "keydown", "touchstart", "scroll"] as const;
  events.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
