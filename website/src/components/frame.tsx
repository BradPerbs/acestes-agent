import type { ElementType, ReactNode } from "react";

/**
 * Open borderless layout primitives aligned with Acestes Cloud's matte canvas.
 * Content breathes freely inside a centered max-width column with no side rails,
 * dashed grid cages, or corner boxes.
 */

export function Container({
  children,
  className = "",
  as: Tag = "div",
}: {
  children?: ReactNode;
  className?: string;
  as?: ElementType;
}) {
  return (
    <Tag className={`relative mx-auto w-[calc(100%-2rem)] max-w-[1280px] sm:w-[calc(100%-3rem)] ${className}`}>
      {children}
    </Tag>
  );
}

export function Section({
  children,
  id,
  className = "",
  label,
}: {
  children: ReactNode;
  id?: string;
  className?: string;
  label?: string;
}) {
  return (
    <section id={id} aria-label={label} className="relative py-12 sm:py-20">
      <Container className={className}>{children}</Container>
    </section>
  );
}

export function Corner({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`hidden ${className}`} />;
}

export function Corners() {
  return null;
}

export function Gap({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const h = size === "sm" ? "h-6 sm:h-10" : size === "lg" ? "h-16 sm:h-24" : "h-10 sm:h-16";
  return <div aria-hidden="true" className={h} />;
}

export function Callout({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`matte-card ${className}`}>{children}</div>;
}

export function Strips() {
  return null;
}
