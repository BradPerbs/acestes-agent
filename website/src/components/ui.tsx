import type { AnchorHTMLAttributes, ReactNode } from "react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "./icon";

type Variant = "solid" | "accent" | "outline" | "ghost";

const variants: Record<Variant, string> = {
  solid: "bg-fg text-bg hover:bg-fg/85",
  accent: "bg-accent-strong text-accent-fg hover:bg-accent",
  outline: "border border-line bg-panel text-fg hover:border-fg/25 hover:bg-panel-2",
  ghost: "text-muted hover:text-fg",
};

export const buttonClass = (variant: Variant = "solid", size: "sm" | "md" | "lg" = "md") =>
  [
    "group/btn inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[-0.01em] transition-[background-color,border-color,color] duration-200",
    size === "sm" ? "h-9 px-4 text-sm" : size === "lg" ? "h-12 px-6 text-[16px]" : "h-11 px-5 text-[15px]",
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

/** Clean soft pill eyebrow label. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={`inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1 text-[12px] font-medium tracking-[0.01em] text-accent ${className}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
      {children}
    </p>
  );
}

/** Soft rounded mono pill tag. */
export function Bracket({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-line bg-panel-2 px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-wide text-muted ${className}`}
    >
      {children}
    </span>
  );
}
