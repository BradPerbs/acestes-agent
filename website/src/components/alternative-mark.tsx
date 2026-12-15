import type { AlternativeItem } from "@/lib/alternatives-data";
import { BrandIcon } from "./icon";

type LogoConfig =
  | { kind: "tile"; src: string; bg?: string; pad?: string }
  | { kind: "icon"; src: string; darkSrc?: string; invertDark?: boolean };

const COMPETITOR_LOGOS: Record<string, LogoConfig> = {
  manus: { kind: "tile", src: "/logos/alternatives/manus.svg" },
  openclaw: { kind: "icon", src: "/logos/alternatives/openclaw.svg" },
  hermes: { kind: "tile", src: "/logos/alternatives/hermes.png", bg: "bg-white" },
  rakazo: { kind: "tile", src: "/logos/alternatives/rakazo.png" },
  devin: { kind: "icon", src: "/logos/alternatives/devin.svg", invertDark: true },
  "perplexity-teammates": { kind: "tile", src: "/logos/alternatives/perplexity-teammates.svg", bg: "bg-black" },
  paperclip: { kind: "tile", src: "/logos/alternatives/paperclip.svg", bg: "bg-[#0a0a0a]" },
  lindy: { kind: "tile", src: "/logos/alternatives/lindy.png" },
  viktor: { kind: "tile", src: "/logos/alternatives/viktor.png" },
  hark: {
    kind: "icon",
    src: "/logos/alternatives/hark-dark.png",
    darkSrc: "/logos/alternatives/hark-light.png",
  },
  instinct: { kind: "tile", src: "/logos/alternatives/instinct.png", bg: "bg-white", pad: "p-1" },
  poke: { kind: "tile", src: "/logos/alternatives/poke.png" },
  town: { kind: "tile", src: "/logos/alternatives/town.png", bg: "bg-[#141413]" },
  pally: { kind: "tile", src: "/logos/alternatives/pally.png", bg: "bg-black" },
};

/**
 * Renders the real official logo for every competitor.
 * Set `bare` in heroes and open headers so vector marks sit directly on the page without a card box.
 */
export function CompetitorMark({
  item,
  size = "md",
  bare = false,
}: {
  item: Pick<AlternativeItem, "slug" | "shortName" | "brandIcon">;
  size?: "sm" | "md" | "lg" | "hero";
  bare?: boolean;
}) {
  const tileBox =
    size === "sm"
      ? "size-7 rounded-lg"
      : size === "hero"
        ? "size-14 rounded-2xl sm:size-16"
        : size === "lg"
          ? "size-11 rounded-xl"
          : "size-9 rounded-xl";

  const vectorPx = size === "sm" ? 18 : size === "hero" ? 50 : size === "lg" ? 32 : 24;
  const imgClass =
    size === "sm"
      ? "size-5"
      : size === "hero"
        ? "size-13 sm:size-15"
        : size === "lg"
          ? "size-9"
          : "size-6";

  if (item.brandIcon) {
    const colorClass =
      item.brandIcon === "claude"
        ? "text-[#d97757]"
        : item.brandIcon === "meta"
          ? "text-[#0081fb]"
          : "text-fg";

    if (bare) {
      return (
        <span aria-hidden="true" className="inline-grid shrink-0 place-items-center">
          <BrandIcon name={item.brandIcon} size={vectorPx} className={colorClass} />
        </span>
      );
    }

    return (
      <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center ${tileBox}`}>
        <BrandIcon name={item.brandIcon} size={vectorPx} className={colorClass} />
      </span>
    );
  }

  const logo = COMPETITOR_LOGOS[item.slug];

  if (logo?.kind === "tile") {
    return (
      <span
        aria-hidden="true"
        className={`inline-grid shrink-0 place-items-center overflow-hidden ${logo.bg ?? ""} ${
          bare ? "border border-line/60" : "border border-line/70"
        } ${tileBox}`}
      >
        <img
          src={logo.src}
          alt=""
          loading={size === "hero" ? "eager" : "lazy"}
          decoding="async"
          className={`size-full ${logo.pad ? `object-contain ${logo.pad}` : "object-cover"}`}
        />
      </span>
    );
  }

  if (logo?.kind === "icon") {
    const imgProps = {
      alt: "",
      loading: (size === "hero" ? "eager" : "lazy") as "eager" | "lazy",
      decoding: "async" as const,
    };

    return (
      <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center ${bare ? "" : tileBox}`}>
        {logo.darkSrc ? (
          <>
            <img src={logo.src} {...imgProps} className={`${imgClass} object-contain dark:hidden`} />
            <img src={logo.darkSrc} {...imgProps} className={`hidden ${imgClass} object-contain dark:block`} />
          </>
        ) : (
          <img
            src={logo.src}
            {...imgProps}
            className={`${imgClass} object-contain ${logo.invertDark ? "dark:invert" : ""}`}
          />
        )}
      </span>
    );
  }

  return null;
}
