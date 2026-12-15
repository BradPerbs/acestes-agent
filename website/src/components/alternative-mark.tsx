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
  instinct: { kind: "tile", src: "/logos/alternatives/instinct.png", bg: "bg-white", pad: "p-0.5" },
  poke: { kind: "tile", src: "/logos/alternatives/poke.png" },
  town: { kind: "tile", src: "/logos/alternatives/town.png", bg: "bg-[#141413]" },
  pally: { kind: "tile", src: "/logos/alternatives/pally.png", bg: "bg-black" },
};

/** Renders the real official logo for every competitor (SVG brand mark or bundled official icon). */
export function CompetitorMark({
  item,
  size = "md",
}: {
  item: Pick<AlternativeItem, "slug" | "shortName" | "brandIcon">;
  size?: "sm" | "md" | "lg";
}) {
  const box =
    size === "sm"
      ? "size-8 rounded-lg"
      : size === "lg"
        ? "size-11 rounded-xl"
        : "size-9 rounded-xl";
  const iconSize = size === "sm" ? 16 : size === "lg" ? 22 : 18;
  const imgSize = size === "sm" ? "size-[18px]" : size === "lg" ? "size-6" : "size-5";

  if (item.brandIcon) {
    const colorClass =
      item.brandIcon === "claude"
        ? "text-[#d97757]"
        : item.brandIcon === "meta"
          ? "text-[#0081fb]"
          : "text-fg";
    return (
      <span
        aria-hidden="true"
        className={`inline-grid shrink-0 place-items-center border border-line bg-panel ${box}`}
      >
        <BrandIcon name={item.brandIcon} size={iconSize} className={colorClass} />
      </span>
    );
  }

  const logo = COMPETITOR_LOGOS[item.slug];

  if (logo?.kind === "tile") {
    return (
      <span
        aria-hidden="true"
        className={`inline-grid shrink-0 place-items-center overflow-hidden border border-line ${logo.bg ?? "bg-panel"} ${box}`}
      >
        <img
          src={logo.src}
          alt=""
          loading="lazy"
          decoding="async"
          className={`size-full ${logo.pad ? `object-contain ${logo.pad}` : "object-cover"}`}
        />
      </span>
    );
  }

  if (logo?.kind === "icon") {
    return (
      <span
        aria-hidden="true"
        className={`inline-grid shrink-0 place-items-center border border-line bg-panel ${box}`}
      >
        {logo.darkSrc ? (
          <>
            <img
              src={logo.src}
              alt=""
              loading="lazy"
              decoding="async"
              className={`${imgSize} object-contain dark:hidden`}
            />
            <img
              src={logo.darkSrc}
              alt=""
              loading="lazy"
              decoding="async"
              className={`hidden ${imgSize} object-contain dark:block`}
            />
          </>
        ) : (
          <img
            src={logo.src}
            alt=""
            loading="lazy"
            decoding="async"
            className={`${imgSize} object-contain ${logo.invertDark ? "dark:invert" : ""}`}
          />
        )}
      </span>
    );
  }

  return null;
}
