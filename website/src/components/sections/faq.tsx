import { useId, useRef, useState } from "react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { faqItems, type FaqItem } from "@/lib/faq-data";
import { FAQ_ZH, type SiteLocale } from "@/lib/i18n";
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
        duration: open ? 0.5 : 0.35,
        ease: open ? "expo.out" : "power3.inOut",
        overwrite: true,
      });
      if (open) {
        gsap.fromTo(copy, { autoAlpha: 0, y: -6 }, { autoAlpha: 1, y: 0, duration: 0.45, delay: 0.06, overwrite: true });
      } else {
        gsap.to(copy, { autoAlpha: 0, duration: 0.2, overwrite: true });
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
          className="flex w-full items-center justify-between gap-6 px-5 py-6 text-left text-[16px] font-medium tracking-[-0.01em] transition-colors hover:bg-panel sm:px-8"
        >
          <span>{item.q}</span>
          <Turn open={open} className="shrink-0 text-muted">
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
        <p className="px-5 pb-7 text-[15px] leading-[1.68] text-muted sm:px-8">{item.a}</p>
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
      <div className="grid lg:grid-cols-[2fr_3fr]">
        <div className="border-b border-line px-5 py-12 sm:px-10 lg:border-r lg:border-b-0">
          <div className="lg:sticky lg:top-28">
            <Eyebrow>{zh ? "常见问题" : "faq"}</Eyebrow>
            <h2 className="mt-4 font-display text-[36px] leading-[1.05] font-medium tracking-[-0.03em] sm:text-[40px]">
              {zh ? (
                <>
                  疑问，
                  <br />
                  逐一解答。
                </>
              ) : (
                <>
                  Questions,
                  <br />
                  answered.
                </>
              )}
            </h2>
            <p className="mt-5 max-w-[340px] text-[15px] leading-relaxed text-muted">
              {zh ? (
                <>
                  还有其他问题？查看{" "}
                  <a
                    href={`${site.repo}/blob/main/README.zh-CN.md`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
                  >
                    中文说明文档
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
                </>
              )}
            </p>
          </div>
        </div>
        <div>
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
