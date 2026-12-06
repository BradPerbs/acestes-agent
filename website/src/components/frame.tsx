import type { ElementType, ReactNode } from "react";

/**
 * Open, generous layout primitives matching Acestes's rounded OLED UI:
 * no vertical blueprint rails, no dashed gutters, just clean centered width
 * and airy breathing room between sections.
 */

export function Container({
  children,
  className = "",
  wide = false,
  as: Tag = "div",
}: {
  children?: ReactNode;
  className?: string;
  wide?: boolean;
  as?: ElementType;
}) {
  const max = wide ? "max-w-[1320px]" : "max-w-[1200px]";
  return <Tag className={`relative mx-auto w-full px-4 sm:px-6 lg:px-8 ${max} ${className}`}>{children}</Tag>;
}

export function Section({
  children,
  id,
  className = "",
  containerClassName = "",
  wide = false,
  label,
}: {
  children: ReactNode;
  id?: string;
  className?: string;
  containerClassName?: string;
  wide?: boolean;
  label?: string;
}) {
  return (
    <section id={id} aria-label={label} className={`relative scroll-mt-24 py-16 sm:py-24 ${className}`}>
      <Container wide={wide} className={containerClassName}>
        {children}
      </Container>
    </section>
  );
}

export function Gap({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const h = size === "sm" ? "h-4 sm:h-6" : size === "lg" ? "h-10 sm:h-16" : "h-6 sm:h-10";
  return <div aria-hidden="true" className={h} />;
}
