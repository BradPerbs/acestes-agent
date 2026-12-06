import { useId, useRef, useState } from "react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { faqItems, type FaqItem } from "@/lib/faq-data";
import { site } from "@/lib/site";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { Turn } from "../motion-fx";
import { Section } from "../frame";
import { Icon } from "../icon";
import { Eyebrow } from "../ui";

function Item({ item, open, onToggle }: { item: FaqItem; open: boolean; onToggle: () => void }) {
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [initiallyOpen] = useState(open);

  useGSAP(
    () => {
      const el = body.current;
      const copy = el?.firstElementChild;
      if (!el || !copy) return;
      if (prefersReducedMotion()) {
        gsap.set(el, { height: open ? "auto" : 0 });
        return;
      }
      gsap.to(el, {
        height: open ? "auto" : 0,
        duration: open ? 0.45 : 0.3,
        ease: open ? "expo.out" : "power3.inOut",
        overwrite: true,
      });
      if (open) {
        gsap.fromTo(copy, { autoAlpha: 0, y: -4 }, { autoAlpha: 1, y: 0, duration: 0.4, delay: 0.05, overwrite: true });
      } else {
        gsap.to(copy, { autoAlpha: 0, duration: 0.18, overwrite: true });
      }
    },
    { dependencies: [open] },
  );

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition-colors duration-200 ${
        open ? "border-accent/30 bg-panel" : "border-line bg-panel/60 hover:bg-panel"
      }`}
    >
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-5 px-5 py-5 text-left text-[16px] font-medium tracking-[-0.01em] text-fg sm:px-6"
        >
          <span>{item.q}</span>
          <Turn open={open} className={`shrink-0 ${open ? "text-accent" : "text-muted"}`}>
            <Icon icon={ArrowDown01Icon} size={18} strokeWidth={2} />
          </Turn>
        </button>
      </h3>
      <div
        ref={body}
        id={`${id}-a`}
        role="region"
        aria-labelledby={`${id}-q`}
        className="overflow-hidden"
        style={{ height: initiallyOpen ? "auto" : 0 }}
        inert={!open}
      >
        <p className="px-5 pb-6 text-[15px] leading-[1.68] text-muted sm:px-6">{item.a}</p>
      </div>
    </div>
  );
}

export function Faq({ items = faqItems }: { items?: FaqItem[] }) {
  const [open, setOpen] = useState(0);
  return (
    <Section id="faq" label="Frequently asked questions">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
        <div>
          <div className="lg:sticky lg:top-28">
            <Eyebrow>FAQ</Eyebrow>
            <h2 className="mt-5 text-[34px] leading-[1.06] font-medium tracking-[-0.032em] sm:text-[42px]">
              Questions,
              <br />
              answered.
            </h2>
            <p className="mt-4 max-w-[360px] text-[15.5px] leading-[1.65] text-muted">
              Everything you need to know about Desktop, Acestes Cloud, security guardrails, and supported runtimes.
              Still curious? Read the{" "}
              <a
                href={`${site.repo}#readme`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
              >
                README
              </a>{" "}
              or{" "}
              <a
                href={site.issues}
                target="_blank"
                rel="noopener noreferrer"
                className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
              >
                open an issue
              </a>
              .
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {items.map((item, i) => (
            <Item
              key={item.q}
              item={item}
              open={open === i}
              onToggle={() => setOpen((o) => (o === i ? -1 : i))}
            />
          ))}
        </div>
      </div>
    </Section>
  );
}
