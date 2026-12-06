import { useRef } from "react";
import { ArrowRight01Icon, CloudIcon } from "@hugeicons/core-free-icons";
import { AppVersion } from "@/components/app-version";
import { gsap, prefersReducedMotion, SplitText, useGSAP } from "@/lib/gsap";
import { DownloadButton } from "../download-button";
import { Container } from "../frame";
import { HeroScene } from "../hero-scene";
import { SoundToggle } from "../sound-toggle";
import { Icon } from "../icon";

const DESCENDERS = /[gjpqy]/i;
const ROOM = 0.15;

function titleIntro(title: HTMLElement) {
  const groups = gsap.utils.toArray<HTMLElement>("[data-title-line]", title);
  const height = title.offsetHeight;
  const splits = groups.map((g) =>
    SplitText.create(g, { type: "lines,words,chars", linesClass: "hero-line", wordsClass: "hero-word" }),
  );
  const lines = splits.flatMap((s) => s.lines as HTMLElement[]);
  const words = splits.flatMap((s) => s.words as HTMLElement[]);

  gsap.set(title, { height, display: "flex", flexDirection: "column", justifyContent: "flex-end" });
  gsap.set(words, { display: "inline-flex", whiteSpace: "nowrap" });

  const sizes = lines.map((l) => l.offsetHeight);
  const rolled = new Set<HTMLElement>();
  lines.forEach((line, li) => {
    const below = sizes.slice(li).reduce((a, b) => a + b, 0);
    gsap.set(line, {
      overflow: "hidden",
      height: sizes[li] * (1 + ROOM),
      y: below * ROOM,
      transformOrigin: "top center",
    });
    line.querySelectorAll<HTMLElement>(".hero-word > *").forEach((c, n) => {
      if ((n % 5 === 0 || n % 8 === 0) && !DESCENDERS.test(c.textContent ?? "")) {
        c.innerHTML += "<br>" + c.innerHTML;
        rolled.add(c);
      }
    });
  });

  gsap.set(title, { autoAlpha: 1 });

  const tl = gsap.timeline({
    delay: 0.15,
    onComplete: () => {
      splits.forEach((s) => s.revert());
      gsap.set(title, { clearProps: "height,display,flexDirection,justifyContent" });
    },
  });
  const gap = lines.length > 2 ? 1.2 / (lines.length - 1) : 0.6;
  lines.forEach((line, li) => {
    const chars = gsap.utils.toArray<HTMLElement>(".hero-word > *", line);
    const jitter = chars.map((_, i) => i * gsap.utils.random(1, 5, 1) * 0.004);
    tl.fromTo(
      chars,
      { y: "100%" },
      {
        y: (_, c: HTMLElement) => (rolled.has(c) ? "-50%" : "0%"),
        duration: 0.9,
        ease: "power4.inOut",
        stagger: (i) => jitter[i],
      },
      li * gap * 1.05,
    );
    tl.from(line, { height: 0, duration: 1.15, ease: "power4.inOut" }, li * gap);
  });

  return {
    revert: () => {
      tl.kill();
      splits.forEach((s) => s.revert());
      gsap.set(title, { clearProps: "height,display,flexDirection,justifyContent" });
    },
  };
}

export function Hero() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      const title = el?.querySelector<HTMLElement>("[data-hero-title]");
      const fades = gsap.utils.toArray<HTMLElement>("[data-hero-fade]", el);
      if (!el || !title) return;

      if (prefersReducedMotion()) {
        gsap.set([title, ...fades], { autoAlpha: 1 });
        return;
      }

      gsap.fromTo(
        fades,
        { autoAlpha: 0, y: 14 },
        { autoAlpha: 1, y: 0, duration: 0.9, ease: "expo.out", stagger: 0.08, delay: 0.65, clearProps: "transform" },
      );

      gsap.fromTo(
        el.querySelector("[data-panel]"),
        { clipPath: "inset(4% 2% 4% 2% round 36px)" },
        { clipPath: "inset(0% 0% 0% 0% round 32px)", duration: 1.35, ease: "expo.out" },
      );

      gsap.to(el.querySelector("[data-hero-copy]"), {
        y: -60,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: el, start: 0, end: "bottom 20%", scrub: true },
      });

      let intro: { revert: () => void } | undefined;
      let dead = false;
      document.fonts.ready.then(() => {
        if (!dead) intro = titleIntro(title);
      });
      return () => {
        dead = true;
        intro?.revert();
      };
    },
    { scope: root },
  );

  return (
    <section id="top" ref={root} aria-labelledby="hero-title" className="relative pt-2 pb-10 sm:pt-3 sm:pb-16">
      <Container wide>
        <div
          data-panel
          className="@container relative isolate overflow-hidden rounded-[28px] bg-[#07050d] text-white ring-1 ring-black/10 sm:rounded-[32px] dark:ring-white/10"
          style={{ clipPath: "inset(0% 0% 0% 0% round 32px)" }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10"
            style={{
              background: "radial-gradient(90% 55% at 50% 100%, #5b21b6 0%, #2a1360 30%, #120a26 58%, #07050d 85%)",
            }}
          />
          <HeroScene className="absolute inset-0 -z-10" />

          <div
            data-hero-copy
            className="relative flex min-h-[clamp(620px,calc(100svh-6.75rem),880px)] flex-col items-center justify-center px-5 pt-12 pb-[clamp(220px,24cqw,310px)] text-center sm:px-10 sm:pt-14"
          >
            <a
              data-hero-fade
              data-reveal
              data-hover
              href="/cloud"
              className="group/ann inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/20 bg-white/[0.06] py-1.5 pr-1.5 pl-4 text-[13px] text-white/90 backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/10"
            >
              <span className="truncate">
                <span className="font-medium text-[#d8c4ff]">Acestes Cloud</span>
                <span className="text-white/70"> · coming soon</span>
              </span>
              <span
                data-nudge="x"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[#3b0f8f]"
              >
                <Icon icon={ArrowRight01Icon} size={14} strokeWidth={2.2} />
              </span>
            </a>

            <h1
              id="hero-title"
              data-hero-title
              data-reveal
              className="mt-7 max-w-[1000px] text-[40px] leading-[1.03] font-medium tracking-[-0.035em] [font-kerning:none] min-[400px]:text-[44px] sm:text-[56px] lg:text-[70px]"
            >
              <span data-title-line className="block sm:whitespace-nowrap">
                Every server. Every screen.
              </span>
              <span data-title-line className="block text-balance text-[#d8c4ff]">
                One agent on guard.
              </span>
            </h1>

            <p
              data-hero-fade
              data-reveal
              className="mt-5 max-w-[580px] text-[17px] leading-relaxed text-balance text-white/75 sm:text-[19px]"
            >
              An AI agent that runs your servers and desktop apps, asks before changes, and remembers everything.
            </p>

            <div
              data-hero-fade
              data-reveal
              className="relative z-20 mt-8 flex flex-wrap items-center justify-center gap-3.5"
            >
              <DownloadButton tone="light" other={false} />
              <a
                href="/cloud"
                data-hover
                data-press
                className="inline-flex h-[52px] items-center gap-2.5 rounded-full border border-white/25 bg-white/[0.06] px-6 text-[15.5px] font-medium text-white backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/[0.12]"
              >
                <Icon icon={CloudIcon} size={18} strokeWidth={1.8} />
                <span>Acestes Cloud</span>
                <span className="rounded-full bg-[#7c3aed]/40 px-2 py-0.5 font-mono text-[10.5px] tracking-wide text-[#e9ddff]">
                  Soon
                </span>
              </a>
            </div>
          </div>

          <div
            data-hero-fade
            data-reveal
            className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-5 pb-4 font-mono text-[11.5px] tracking-wide text-white/60 sm:px-7 sm:pb-5 sm:text-[12px]"
          >
            <p>
              v<AppVersion /> · Free Desktop · Cloud coming soon
            </p>
            <SoundToggle variant="label" className="text-white/70" />
          </div>
        </div>
      </Container>
    </section>
  );
}
