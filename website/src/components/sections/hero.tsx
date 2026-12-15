import { Fragment, useRef } from "react";
import { CloudIcon } from "@hugeicons/core-free-icons";
import { AppMock } from "@/components/app-mock";
import { AppVersion } from "@/components/app-version";
import { CloudAppMock } from "@/components/cloud-app-mock";
import { gsap, prefersReducedMotion, SplitText, useGSAP } from "@/lib/gsap";
import { DownloadButton } from "../download-button";
import { Container } from "../frame";
import { HeroScene } from "../hero-scene";
import { BrandIcon, Icon } from "../icon";
import type { BrandName } from "@/lib/brand-paths";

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

/** The models named in the hero line, each with its mark in its own colour. */
const MODELS: { name: string; brand: BrandName; tint: string }[] = [
  { name: "Grok", brand: "grok", tint: "text-white" },
  { name: "Claude", brand: "claude", tint: "text-[#d97757]" },
  { name: "Codex", brand: "openai", tint: "text-white" },
  { name: "Gemini", brand: "gemini", tint: "text-[#7aa7ff]" },
];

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
        { clipPath: "inset(5% 3% 5% 3% round 28px)" },
        { clipPath: "inset(0% 0% 0% 0% round 20px)", duration: 1.4, ease: "expo.out" },
      );

      // The app window rises in under the copy, half above the fold.
      gsap.fromTo(
        el.querySelector("[data-hero-app]"),
        { autoAlpha: 0, y: 90 },
        { autoAlpha: 1, y: 0, duration: 1.5, ease: "expo.out", delay: 0.85, clearProps: "transform" },
      );

      gsap.to(el.querySelector("[data-hero-copy]"), {
        y: -60,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: el, start: 0, end: "+=520", scrub: true },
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
    <section id="top" ref={root} aria-labelledby="hero-title" className="relative">
      <Container className="border-x border-line bg-bg p-2 sm:p-3">
        <div
          data-panel
          className="@container relative isolate overflow-hidden rounded-[20px] bg-[#07050d] text-white"
          style={{ clipPath: "inset(0% 0% 0% 0% round 20px)" }}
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
            className="relative flex flex-col items-center px-5 pt-12 text-center sm:px-10 sm:pt-16"
          >
            <h1
              id="hero-title"
              data-hero-title
              data-reveal
              className="max-w-[1000px] font-display text-[40px] leading-[1.03] font-medium tracking-[-0.035em] [font-kerning:none] min-[400px]:text-[44px] sm:text-[56px] lg:text-[70px]"
            >
              <span data-hero-fade data-reveal className="mb-5 block font-sans text-[15px] font-medium tracking-normal text-white/60 sm:text-[16px]">
                Open source Grok bot
              </span>
              <span data-title-line className="block sm:whitespace-nowrap">
                Your personal AI bots.
              </span>
              <span data-title-line className="block text-balance text-[#d8c4ff]">
                Always working for you.
              </span>
            </h1>

            <p
              data-hero-fade
              data-reveal
              className="mt-5 max-w-[860px] text-[17px] leading-relaxed text-balance text-white/70 sm:text-[19px]"
            >
              Run{" "}
              {MODELS.map((m, i) => (
                <Fragment key={m.name}>
                  <span className="font-medium whitespace-nowrap text-white">
                    <BrandIcon name={m.brand} size={17} className={`mr-1.5 inline-block -translate-y-px align-middle ${m.tint}`} />
                    {m.name}
                  </span>
                  {i < MODELS.length - 1 ? ", " : " "}
                </Fragment>
              ))}
              and your own models as one open source bot that works your servers and desktop apps.
            </p>

            <div
              data-hero-fade
              data-reveal
              className="relative z-20 mt-8 flex flex-wrap items-center justify-center gap-3.5"
            >
              <DownloadButton tone="light" split />
              <a
                href="/cloud"
                data-hover
                data-press
                className="inline-flex h-[52px] items-center gap-2.5 rounded-full border border-white/25 bg-white/[0.06] px-6 text-[15.5px] font-medium text-white backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/[0.12]"
              >
                <Icon icon={CloudIcon} size={18} strokeWidth={1.8} />
                <span>Acestes Cloud</span>
              </a>
            </div>
          </div>

          <div data-hero-app className="relative z-10 mx-auto mt-10 w-full max-w-[1280px] px-3 sm:mt-11 sm:px-8">
            {/* Mobile (< md): clean single Desktop App preview */}
            <div className="md:hidden">
              <AppMock
                replay={false}
                frameClassName="rounded-[14px] shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_60px_160px_-40px_rgb(0_0_0/0.9),0_0_120px_-20px_rgb(124_58_237/0.45)]"
              />
            </div>

            {/* Desktop (md+): 3-platform composition (Cloud Safari + Desktop App bottom-left + iPhone bottom-right) */}
            <div className="relative hidden md:block md:pb-[10%] lg:pb-[9.5%]">
              {/* Layer 1 (Back upper-center): Acestes Cloud in macOS Safari + synced iPhone bottom-right */}
              <div className="ml-[12%] w-[79%]">
                <CloudAppMock
                  wrapperClassName="static"
                  frameClassName="shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_50px_140px_-35px_rgb(0_0_0/0.9),0_0_120px_-25px_rgb(124_58_237/0.42)]"
                  phoneClassName="pointer-events-auto absolute right-[1%] bottom-0 z-30 w-[19%] lg:w-[18.5%]"
                >
                  {/* Layer 2 (Front bottom-left): Native Acestes Desktop App */}
                  <div className="pointer-events-auto absolute bottom-0 left-0 z-20 w-[53%] lg:w-[52%]">
                    <AppMock
                      replay={false}
                      frameClassName="rounded-[14px] shadow-[0_0_0_1px_rgb(255_255_255/0.18),0_36px_96px_-14px_rgb(0_0_0/0.96),0_12px_36px_-6px_rgb(0_0_0/0.85)]"
                    />
                  </div>
                </CloudAppMock>
              </div>
            </div>
          </div>

          <div
            data-hero-fade
            data-reveal
            className="relative flex items-end justify-between gap-4 px-5 pt-8 pb-4 font-mono text-[11.5px] tracking-wide text-white/60 sm:px-7 sm:pt-10 sm:pb-5 sm:text-[12px]"
          >
            <p>
              v<AppVersion /> · Free Desktop · Acestes Cloud live
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
