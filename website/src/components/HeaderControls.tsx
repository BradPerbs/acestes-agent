import { useEffect, useRef, useState } from "react";
import { Cancel01Icon, CloudIcon, Menu01Icon } from "@hugeicons/core-free-icons";
import { gsap, useGSAP } from "@/lib/gsap";
import { GitHubStarsLink } from "./github-stars";
import { Icon } from "./icon";
import { ThemeToggle } from "./theme-toggle";
import { site } from "@/lib/site";
import { buttonClass } from "./ui";

export type NavItem = {
  href: string;
  label: string;
  badge?: string;
  external?: boolean;
};

export function HeaderControls({ links }: { links: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useGSAP(
    () => {
      if (!open || !panel.current) return;
      gsap.fromTo(panel.current, { height: 0 }, { height: "auto", duration: 0.45, ease: "expo.out" });
      gsap.fromTo(
        panel.current.querySelectorAll("a"),
        { autoAlpha: 0, y: -6 },
        { autoAlpha: 1, y: 0, stagger: 0.035, duration: 0.35, delay: 0.04 },
      );
    },
    { dependencies: [open], scope: wrap },
  );

  return (
    <div ref={wrap} className="flex items-center gap-1.5">
      <GitHubStarsLink />
      <ThemeToggle />

      {/* Paired dual-action capsule: Acestes Cloud + Download */}
      <div className="ml-1 inline-flex h-10 items-center rounded-full border border-line bg-panel/80 p-1 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]">
        <a
          href={site.cloud}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open Acestes Cloud"
          data-press
          className="group/cloud inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-medium tracking-[-0.01em] whitespace-nowrap text-fg/85 transition-colors hover:bg-accent/15 hover:text-fg sm:px-3"
        >
          <Icon
            icon={CloudIcon}
            size={15}
            strokeWidth={1.9}
            className="shrink-0 text-accent transition-transform duration-200 group-hover/cloud:scale-105"
          />
          <span className="hidden sm:inline">
            <span className="hidden xl:inline">Acestes </span>Cloud
          </span>
        </a>
        <a
          href="/#download"
          data-press
          className="inline-flex h-8 items-center justify-center rounded-full bg-fg px-3.5 text-[13.5px] font-medium tracking-[-0.01em] whitespace-nowrap text-bg transition-colors hover:bg-fg/85"
        >
          Download
        </a>
      </div>

      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((v) => !v)}
        className="grid size-9 place-items-center rounded-full text-fg transition-colors hover:bg-panel-2 lg:hidden"
      >
        <Icon icon={open ? Cancel01Icon : Menu01Icon} size={20} />
      </button>

      {open && (
        <div
          ref={panel}
          id="mobile-nav"
          className="fixed inset-x-0 top-16 z-50 overflow-hidden border-b border-line bg-bg/95 backdrop-blur-xl md:top-[76px] lg:hidden"
        >
          <nav aria-label="Mobile" className="mx-auto w-[calc(100%-1.5rem)] py-2 sm:w-[calc(100%-3rem)]">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={() => setOpen(false)}
                {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="flex items-center justify-between border-b border-line py-3.5 text-[17px] last:border-0"
              >
                <span className="flex items-center gap-2">
                  {l.label}
                  {l.badge && (
                    <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[10.5px] font-medium text-accent">
                      {l.badge}
                    </span>
                  )}
                </span>
                <span className="font-mono text-[11px] text-subtle">{l.external ? "↗" : "→"}</span>
              </a>
            ))}
            <div className="my-3 flex flex-col gap-2">
              <a href="/#download" onClick={() => setOpen(false)} className={`${buttonClass("solid", "md")} w-full`}>
                Download Free Desktop App
              </a>
              <a
                href={site.cloud}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className={`${buttonClass("outline", "md")} w-full`}
              >
                Open Acestes Cloud ↗
              </a>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
