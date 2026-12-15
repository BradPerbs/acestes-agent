import { Fragment, useRef } from "react";
import { CloudIcon } from "@hugeicons/core-free-icons";
import { AppMock } from "@/components/app-mock";
import { AppVersion } from "@/components/app-version";
import { CloudAppMock } from "@/components/cloud-app-mock";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { DownloadButton } from "../download-button";
import { Container } from "../frame";
import { HeroScene } from "../hero-scene";
import { BrandIcon, Icon } from "../icon";
import type { BrandName } from "@/lib/brand-paths";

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
      if (!el || prefersReducedMotion()) return;

      gsap.to(el.querySelector("[data-hero-copy]"), {
        y: -60,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: el, start: 0, end: "+=520", scrub: true },
      });
    },
    { scope: root },
  );

  return (
    <section id="top" ref={root} aria-labelledby="hero-title" className="relative">
      <Container className="border-x border-line bg-bg p-2 sm:p-3">
        <div
          data-panel
          className="@container relative isolate overflow-hidden rounded-[20px] bg-[#07050d] text-white"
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
            className="hero-copy-in relative flex flex-col items-center px-5 pt-12 text-center sm:px-10 sm:pt-16"
          >
            <h1
              id="hero-title"
              data-hero-title
              className="max-w-[1000px] font-display text-[40px] leading-[1.03] font-medium tracking-[-0.035em] [font-kerning:none] min-[400px]:text-[44px] sm:text-[56px] lg:text-[70px]"
            >
              <span className="mb-5 block font-sans text-[15px] font-medium tracking-normal text-white/75 sm:text-[16px]">
                Open source Grok bot
              </span>
              <span data-title-line className="block sm:whitespace-nowrap">
                Your personal AI bots.
              </span>
              <span data-title-line className="block text-balance text-[#d8c4ff]">
                Always working for you.
              </span>
            </h1>

            <p className="mt-5 max-w-[860px] text-[17px] leading-relaxed text-balance text-white/75 sm:text-[19px]">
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

            <div className="relative z-20 mt-8 flex flex-wrap items-center justify-center gap-3.5">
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

          <div data-hero-app className="hero-app-in relative z-10 mx-auto mt-10 w-full max-w-[1320px] px-3 sm:mt-11 sm:px-8">
            {/* Mobile (< md): clean single Desktop App preview */}
            <div className="md:hidden">
              <AppMock
                replay={false}
                frameClassName="rounded-[14px] shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_60px_160px_-40px_rgb(0_0_0/0.9),0_0_120px_-20px_rgb(124_58_237/0.45)]"
              />
            </div>

            {/* Desktop (md+): centered 3-platform composition (Cloud Safari dead-center + Desktop App left + iPhone right) */}
            <div className="relative hidden md:block md:pb-[3%] lg:pb-[2.5%]">
              {/* Layer 1 (Back dead-center): Acestes Cloud in macOS Safari + synced iPhone right */}
              <div className="mx-auto w-[78%]">
                <CloudAppMock
                  wrapperClassName="static"
                  frameClassName="shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_50px_140px_-35px_rgb(0_0_0/0.9),0_0_120px_-25px_rgb(124_58_237/0.42)]"
                  phoneClassName="pointer-events-auto absolute right-0 bottom-[5%] z-30 w-[18.5%] lg:w-[18%]"
                >
                  {/* Layer 2 (Front left): Native Acestes Desktop App */}
                  <div className="pointer-events-auto absolute bottom-[5%] left-0 z-20 w-[49%] lg:w-[47.5%]">
                    <AppMock
                      replay={false}
                      frameClassName="rounded-[14px] shadow-[0_0_0_1px_rgb(255_255_255/0.18),0_36px_96px_-14px_rgb(0_0_0/0.96),0_12px_36px_-6px_rgb(0_0_0/0.85)]"
                    />
                  </div>
                </CloudAppMock>
              </div>
            </div>
          </div>

          <div className="relative flex items-end justify-between gap-4 px-5 pt-8 pb-4 font-mono text-[11.5px] tracking-wide text-white/70 sm:px-7 sm:pt-10 sm:pb-5 sm:text-[12px]">
            <p>
              v<AppVersion /> · Free Desktop · Acestes Cloud live
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
