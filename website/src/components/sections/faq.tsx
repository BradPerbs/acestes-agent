import { useId, useRef, useState } from "react";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { faqItems, type FaqItem } from "@/lib/faq-data";
import { FAQ_ZH, type SiteLocale } from "@/lib/i18n";
import { site } from "@/lib/site";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { Section } from "../frame";
import { Icon } from "../icon";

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
    <div className="border-b border-line last:border-b-0">
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-6 py-5 text-left text-[16px] font-medium tracking-[-0.01em] text-fg transition-colors hover:text-fg/80"
        >
          <span>{item.q}</span>
          <span
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform duration-300 ${open ? "rotate-45 text-fg" : ""}`}
          >
            <Icon icon={PlusSignIcon} size={17} strokeWidth={2} />
          </span>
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
        <p className="pb-6 pr-8 text-[15px] leading-[1.68] text-muted">{item.a}</p>
      </div>
    </div>
  );
}

export function Faq({ items, locale = "en" }: { items?: FaqItem[]; locale?: SiteLocale }) {
  const zh = locale === "zh";
  const resolvedItems = items ?? (zh ? FAQ_ZH : faqItems);
  const [open, setOpen] = useState(0);
  return (
    <Section id="faq" label={zh ? "常见问题" : "Frequently asked questions"}>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:gap-16">
        <div>
          <div className="lg:sticky lg:top-28">
            <h2 className="font-display text-[36px] leading-[1.04] font-medium tracking-[-0.035em] text-fg sm:text-[48px]">
              {zh ? "常见问题" : "Questions"}
            </h2>
            <p className="mt-4 max-w-[320px] text-[15.5px] leading-relaxed text-muted">
              {zh ? (
                <>
                  关于 Acestes 和你的数据的简明解答。更多细节可查看{" "}
                  <a
                    href={`${site.repo}/blob/main/README.zh-CN.md`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
                  >
                    说明文档
                  </a>{" "}
                  或{" "}
                  <a
                    href={site.issues}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
                  >
                    提交 Issue
                  </a>
                  。
                </>
              ) : (
                <>
                  Short answers about Acestes, your models and your data. Read the{" "}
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
                </>
              )}
            </p>
          </div>
        </div>
        <div className="border-t border-line">
          {resolvedItems.map((item, i) => (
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
