import { useEffect, useRef, useState } from "react";
import { Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons";
import { gsap, useGSAP } from "@/lib/gsap";
import { site } from "@/lib/site";
import { BrandIcon, Icon } from "./icon";
import { SoundToggle } from "./sound-toggle";
import { ThemeToggle } from "./theme-toggle";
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
      gsap.fromTo(
        panel.current,
        { autoAlpha: 0, y: -10, scale: 0.98 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.3, ease: "expo.out" },
      );
      gsap.fromTo(
        panel.current.querySelectorAll("a"),
        { autoAlpha: 0, y: -4 },
        { autoAlpha: 1, y: 0, stagger: 0.03, duration: 0.25, delay: 0.04 },
      );
    },
    { dependencies: [open], scope: wrap },
  );

  return (
    <div ref={wrap} className="flex items-center gap-1.5">
      <a
        href={site.repo}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Acestes Agent on GitHub"
        className="hidden size-9 place-items-center rounded-full text-muted transition-colors hover:bg-panel-2 hover:text-fg sm:grid"
      >
        <BrandIcon name="github" size={18} />
      </a>
      <span className="hidden sm:block">
        <SoundToggle />
      </span>
      <ThemeToggle />
      <a href="/#download" className={`${buttonClass("solid", "sm")} ml-1.5`}>
        Download
      </a>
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
          className="fixed inset-x-4 top-[72px] z-50 overflow-hidden rounded-3xl border border-line bg-panel/95 p-4 backdrop-blur-xl sm:inset-x-6 md:top-[84px] lg:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={() => setOpen(false)}
                {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="flex items-center justify-between rounded-2xl px-4 py-3 text-[16px] text-fg transition-colors hover:bg-panel-2"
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
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              <a href="/#download" onClick={() => setOpen(false)} className={`${buttonClass("solid", "md")} w-full`}>
                Download Free Desktop App
              </a>
              <a href="/cloud" onClick={() => setOpen(false)} className={`${buttonClass("outline", "md")} w-full`}>
                Explore Acestes Cloud (Coming soon)
              </a>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
