import type { AnchorHTMLAttributes, ReactNode } from "react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "./icon";

type Variant = "solid" | "accent" | "outline" | "ghost";

const variants: Record<Variant, string> = {
  solid: "bg-fg text-bg hover:bg-fg/88",
  accent: "bg-fg text-bg hover:bg-fg/88",
  outline: "bg-control text-fg hover:bg-control-hover",
  ghost: "text-muted hover:text-fg",
};

export const buttonClass = (variant: Variant = "solid", size: "sm" | "md" | "lg" = "md") =>
  [
    "group/btn inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[-0.01em] transition-[background-color,color] duration-200",
    size === "sm" ? "h-9 px-4 text-sm" : size === "lg" ? "h-12 px-6 text-[16px]" : "h-11 px-5 text-[14.5px]",
    variants[variant],
  ].join(" ");

export function ButtonLink({
  variant = "solid",
  size = "md",
  arrow,
  external,
  className = "",
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  arrow?: boolean;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      data-hover
      data-press
      className={`${buttonClass(variant, size)} ${className}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
      {arrow && <Icon icon={ArrowRight01Icon} size={16} strokeWidth={2} nudge="x" className="-mr-1" />}
    </a>
  );
}

/** Quiet sentence-case section label (no monospace slashes or all-caps). */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[13.5px] font-medium text-muted ${className}`}>{children}</p>;
}

/** Subtle matte tag chip. */
export function Bracket({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-control px-2.5 py-0.5 text-[12px] font-medium text-muted ${className}`}>
      {children}
    </span>
  );
}
