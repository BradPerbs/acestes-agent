"use client";

import { useEffect, useState } from "react";
import { StarIcon } from "@hugeicons/core-free-icons";
import { site } from "@/lib/site";
import { BrandIcon, Icon } from "./icon";

const API = "https://api.github.com/repos/BradPerbs/acestes-agent";

// One request per page view, shared if mounted in more than one place.
let latest: Promise<number | null> | null = null;

function fetchStars() {
  latest ??= fetch(API, { headers: { Accept: "application/vnd.github+json" } })
    .then((r) => (r.ok ? r.json() : null))
    .then((r: { stargazers_count?: unknown } | null) =>
      typeof r?.stargazers_count === "number" ? r.stargazers_count : null,
    )
    .catch(() => null);
  return latest;
}

function formatStars(count: number): string {
  if (count >= 1000) {
    const k = count / 1000;
    return `${(k >= 10 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, ""))}k`;
  }
  return String(count);
}

/**
 * GitHub link pill with the live star count. Renders the build-time count
 * immediately, then refreshes from GitHub on mount.
 */
export function GitHubStarsLink({ className = "" }: { className?: string }) {
  const [stars, setStars] = useState<number | null>(site.stars);

  useEffect(() => {
    let live = true;
    fetchStars().then((count) => {
      if (live && count !== null) setStars(count);
    });
    return () => {
      live = false;
    };
  }, []);

  const label =
    stars !== null ? `Acestes Agent on GitHub (${stars.toLocaleString()} stars)` : "Acestes Agent on GitHub";

  return (
    <a
      href={site.repo}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={stars !== null ? `${stars.toLocaleString()} stars on GitHub` : "Acestes Agent on GitHub"}
      className={`group hidden h-9 items-center gap-2 rounded-full border border-line px-3 text-[13.5px] font-medium text-muted transition-colors hover:border-fg/25 hover:bg-panel-2 hover:text-fg sm:inline-flex ${className}`}
    >
      <BrandIcon name="github" size={16} className="shrink-0 text-fg" />
      {stars !== null && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Icon
            icon={StarIcon}
            size={13}
            strokeWidth={2}
            className="shrink-0 text-subtle transition-colors group-hover:text-amber-500 dark:group-hover:text-amber-400"
          />
          <span>{formatStars(stars)}</span>
        </span>
      )}
    </a>
  );
}
