import type { CSSProperties } from "react";

const mask = (src: string): CSSProperties => ({
  maskImage: `url(${src})`,
  WebkitMaskImage: `url(${src})`,
});

/** The blackletter "Acestes" wordmark, painted in currentColor. */
export function Wordmark({ height = 22, className = "" }: { height?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label="Acestes"
      className={`inline-block shrink-0 mask-brand ${className}`}
      style={{ ...mask("/brand/wordmark.png"), height, aspectRatio: "880 / 226" }}
    />
  );
}

/** The "A" app mark in its rounded tile, inverted per theme. */
export function Mark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center bg-fg text-bg ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
    >
      <span
        className="block mask-brand"
        style={{ ...mask("/brand/mark.png"), height: size * 0.56, aspectRatio: "352 / 406" }}
      />
    </span>
  );
}

/** Minimal geometric abstract agent face glyph, painted in `color` or `currentColor`. */
export function FaceGlyph({
  size = 32,
  color,
  className = "",
  label,
}: {
  size?: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-block shrink-0 ${className}`}
      style={{ color }}
      fill="none"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16 3C8.4 3 3 8.4 3 16C3 23.6 8.4 29 16 29C23.6 29 29 23.6 29 16C29 8.4 23.6 3 16 3ZM12.2 12.2C11.1 12.2 10.2 13.1 10.2 14.2V17.4C10.2 18.5 11.1 19.4 12.2 19.4C13.3 19.4 14.2 18.5 14.2 17.4V14.2C14.2 13.1 13.3 12.2 12.2 12.2ZM19.8 12.2C18.7 12.2 17.8 13.1 17.8 14.2V17.4C17.8 18.5 18.7 19.4 19.8 19.4C20.9 19.4 21.8 18.5 21.8 17.4V14.2C21.8 13.1 20.9 12.2 19.8 12.2Z"
        fill="currentColor"
      />
    </svg>
  );
}
