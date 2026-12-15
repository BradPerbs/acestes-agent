import type { AlternativeItem } from "@/lib/alternatives-data";
import { BrandIcon } from "./icon";

/** Renders a real brand icon when we have one, or a crisp monogram badge otherwise. */
export function CompetitorMark({
  item,
  size = "md",
}: {
  item: Pick<AlternativeItem, "shortName" | "brandIcon" | "accent">;
  size?: "sm" | "md" | "lg";
}) {
  const box =
    size === "sm"
      ? "size-8 rounded-lg text-[13px]"
      : size === "lg"
        ? "size-11 rounded-xl text-[17px]"
        : "size-9 rounded-xl text-[14px]";
  const iconSize = size === "sm" ? 15 : size === "lg" ? 21 : 17;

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

  const initial = item.shortName.slice(0, 1).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center border border-line bg-panel font-display font-medium ${box}`}
      style={{ color: item.accent }}
    >
      {initial}
    </span>
  );
}
