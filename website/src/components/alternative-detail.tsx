"use client";

import { useState } from "react";
import { ArrowRight01Icon, PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  ACESTES_GLANCE,
  ALTERNATIVES_UPDATED,
  alternativeHref,
  alternatives,
  type AlternativeItem,
} from "@/lib/alternatives-data";
import { site } from "@/lib/site";
import { CompetitorMark } from "./alternative-mark";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { StillFace } from "./still-face";
import { ButtonLink } from "./ui";

const TOC_ITEMS = [
  { id: "at-a-glance", label: "At a glance" },
  { id: "which-to-choose", label: "Which one fits you" },
  { id: "comparison", label: "Side-by-side comparison" },
  { id: "why-acestes", label: "Why people switch" },
  { id: "faq", label: "Common questions" },
  { id: "sources", label: "Sources" },
  { id: "more-comparisons", label: "More comparisons" },
] as const;

export function AlternativeDetail({
  item,
  related,
}: {
  item: AlternativeItem;
  related: AlternativeItem[];
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const glanceItems = [
    { label: "Price", acestes: ACESTES_GLANCE.price, other: item.glance.price },
    { label: "Where it runs", acestes: ACESTES_GLANCE.whereItRuns, other: item.glance.whereItRuns },
    { label: "AI models", acestes: ACESTES_GLANCE.models, other: item.glance.models },
    { label: "Source code", acestes: ACESTES_GLANCE.sourceCode, other: item.glance.sourceCode },
  ];

  return (
    <article className="relative">
      <Container className="border-x border-line bg-bg">
        {/* Breadcrumb + Hero */}
        <div className="border-b border-line px-5 pt-8 pb-12 sm:px-10 sm:pt-10 sm:pb-16 lg:px-12">
          <nav aria-label="Breadcrumb" className="text-[13.5px] text-muted">
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <a href="/" className="transition-colors hover:text-fg">
                  Home
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li>
                <a href="/alternatives" className="transition-colors hover:text-fg">
                  Alternatives
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">Acestes vs {item.shortName}</li>
            </ol>
          </nav>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-panel px-3 py-1.5">
              <span className="inline-grid size-7 place-items-center rounded-lg border border-accent/30 bg-bg">
                <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
              </span>
              <span className="text-[13px] font-medium text-muted">vs</span>
              <CompetitorMark item={item} size="sm" />
            </div>

            <span className="rounded-full border border-line bg-panel px-3 py-1 text-[13px] text-muted">
              {item.category} · Updated {ALTERNATIVES_UPDATED}
            </span>
          </div>

          <h1 className="mt-6 max-w-[880px] font-display text-[38px] leading-[1.03] font-medium tracking-[-0.035em] text-fg sm:text-[54px]">
            Acestes vs {item.name}
          </h1>

          <p className="mt-5 max-w-[720px] text-[17px] leading-[1.6] text-muted sm:text-[18px]">{item.heroLead}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DownloadButton size="md" other={false} />
            <ButtonLink href={site.cloud} external variant="outline" size="md">
              Open Acestes Cloud ↗
            </ButtonLink>
            <a
              href="/pricing"
              className="inline-flex h-11 items-center px-3 text-[14.5px] font-medium text-muted transition-colors hover:text-fg"
            >
              Compare Acestes plans
            </a>
          </div>
        </div>

        {/* Main comparison column + sticky right sidebar */}
        <div className="grid grid-cols-1 border-b border-line lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 lg:border-r lg:border-line">
            {/* At a glance */}
            <section id="at-a-glance" aria-labelledby="glance-title" className="scroll-mt-24 border-b border-line px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="glance-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
                At a glance
              </h2>
              <p className="mt-2 text-[15px] text-muted">
                The four biggest differences between Acestes and {item.name}.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {glanceItems.map((g) => (
                  <div key={g.label} className="rounded-2xl border border-line bg-panel/40 p-5">
                    <p className="text-[13px] font-medium text-subtle">{g.label}</p>
                    <dl className="mt-3.5 space-y-3 text-[14px] leading-relaxed">
                      <div>
                        <dt className="font-medium text-accent">Acestes</dt>
                        <dd className="mt-0.5 text-fg">{g.acestes}</dd>
                      </div>
                      <div className="border-t border-line/70 pt-3">
                        <dt className="font-medium text-muted">{item.shortName}</dt>
                        <dd className="mt-0.5 text-muted">{g.other}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </section>

            {/* Which one fits you */}
            <section id="which-to-choose" aria-labelledby="choose-title" className="scroll-mt-24 border-b border-line px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="choose-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
                Which one fits you
              </h2>
              <p className="mt-2 text-[15px] text-muted">
                Both tools take on real work. Here is where each one makes more sense.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="rounded-2xl border border-accent/45 bg-accent/[0.04] p-6">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-grid size-7 place-items-center rounded-lg border border-accent/30 bg-bg">
                      <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
                    </span>
                    <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">Choose Acestes when</h3>
                  </div>
                  <ul className="mt-5 space-y-3.5">
                    {item.chooseAcestes.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-[14.5px] leading-relaxed text-fg/90">
                        <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                          <Icon icon={Tick02Icon} size={12} strokeWidth={2.4} />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-line bg-bg p-6">
                  <div className="flex items-center gap-2.5">
                    <CompetitorMark item={item} size="sm" />
                    <h3 className="text-[18px] font-medium tracking-[-0.015em] text-fg">
                      Choose {item.shortName} when
                    </h3>
                  </div>
                  <ul className="mt-5 space-y-3.5">
                    {item.chooseCompetitor.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-[14.5px] leading-relaxed text-muted">
                        <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full border border-line bg-panel text-muted">
                          <Icon icon={Tick02Icon} size={12} strokeWidth={2.2} />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            {/* Full comparison table */}
            <section id="comparison" aria-labelledby="comparison-title" className="scroll-mt-24 border-b border-line px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="comparison-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
                Side-by-side comparison
              </h2>
              <p className="mt-2 text-[15px] text-muted">
                Comparing Acestes Desktop and Acestes Cloud against {item.name} from public docs.
              </p>

              <div className="mt-7 overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[600px] border-collapse text-left text-[14.5px]">
                  <thead>
                    <tr className="border-b border-line bg-panel/70">
                      <th scope="col" className="w-[22%] px-5 py-4 font-medium text-muted">
                        Area
                      </th>
                      <th scope="col" className="w-[39%] bg-accent/[0.07] px-5 py-4 font-medium text-fg">
                        Acestes
                      </th>
                      <th scope="col" className="w-[39%] px-5 py-4 font-medium text-muted">
                        {item.shortName}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {item.rows.map((row) => (
                      <tr key={row.topic} className="align-top transition-colors hover:bg-panel/30">
                        <th scope="row" className="px-5 py-4 font-medium text-fg">
                          {row.topic}
                        </th>
                        <td className="bg-accent/[0.04] px-5 py-4 leading-relaxed text-fg/95">{row.acestes}</td>
                        <td className="px-5 py-4 leading-relaxed text-muted">{row.competitor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Why switch */}
            <section id="why-acestes" aria-labelledby="why-title" className="scroll-mt-24 border-b border-line px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="why-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
                Why people switch to Acestes
              </h2>
              <p className="mt-2 text-[15px] text-muted">
                Open source desktop control, your choice of AI models and optional 24/7 Cloud computers.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
                {item.whySwitch.map((card) => (
                  <div key={card.title} className="rounded-2xl border border-line bg-panel/40 p-5">
                    <h3 className="text-[16.5px] font-medium tracking-[-0.015em] text-fg">{card.title}</h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted">{card.body}</p>
                  </div>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <div>
                  <p className="text-[16px] font-medium text-fg">Try Acestes on your own computer or in the cloud</p>
                  <p className="mt-1 text-[14px] text-muted">
                    Free forever on Windows, macOS and Linux. Acestes Cloud starts at $20/month with AI included.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <DownloadButton size="md" other={false} />
                  <ButtonLink href={site.cloud} external variant="outline" size="md">
                    Acestes Cloud ↗
                  </ButtonLink>
                  <ButtonLink href={site.repo} external variant="ghost" size="md">
                    GitHub ↗
                  </ButtonLink>
                </div>
              </div>
            </section>

            {/* FAQ */}
            <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24 border-b border-line px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="faq-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
                Common questions
              </h2>

              <div className="mt-6 divide-y divide-line border-y border-line">
                {item.faqs.map((f, i) => {
                  const isOpen = openFaq === i;
                  return (
                    <div key={f.q}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : i)}
                        className="flex w-full items-center justify-between gap-4 py-5 text-left text-[16px] font-medium text-fg transition-colors hover:text-accent"
                      >
                        <span>{f.q}</span>
                        <span
                          aria-hidden="true"
                          className={`grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-200 ${
                            isOpen ? "rotate-45 text-fg" : ""
                          }`}
                        >
                          <Icon icon={PlusSignIcon} size={14} strokeWidth={2} />
                        </span>
                      </button>
                      {isOpen && <p className="pb-5 pr-8 text-[15px] leading-relaxed text-muted">{f.a}</p>}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Sources */}
            <section id="sources" aria-labelledby="sources-title" className="scroll-mt-24 px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
              <h2 id="sources-title" className="font-display text-[24px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[28px]">
                Sources
              </h2>
              <p className="mt-2 text-[14.5px] text-muted">
                Details for {item.name} were checked from public documentation on {ALTERNATIVES_UPDATED}. Check each
                provider&apos;s site for the latest availability and pricing.
              </p>

              <ul className="mt-5 space-y-2.5 text-[14.5px]">
                {item.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-fg underline decoration-line underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                    >
                      <span>{src.label}</span>
                      <span aria-hidden="true" className="text-[12px] text-subtle">
                        ↗
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Sticky right sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6 p-6">
              <nav aria-label="On this page">
                <p className="text-[13px] font-medium text-subtle">On this page</p>
                <ul className="mt-3 space-y-1.5 border-l border-line pl-3.5 text-[13.5px]">
                  {TOC_ITEMS.map((entry) => (
                    <li key={entry.id}>
                      <a
                        href={`#${entry.id}`}
                        className="block py-1 text-muted transition-colors hover:text-fg"
                      >
                        {entry.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="rounded-2xl border border-line bg-panel/70 p-5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-grid size-8 place-items-center rounded-lg border border-accent/30 bg-bg">
                    <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={20} />
                  </span>
                  <p className="text-[15px] font-medium text-fg">Try Acestes</p>
                </div>
                <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                  Free on your computer with your own AI accounts, or $20/month in the cloud with a Cloud computer and AI
                  included.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <a
                    href="/#download"
                    data-press
                    className="flex h-10 w-full items-center justify-center rounded-full bg-fg text-[13.5px] font-medium text-bg transition-colors hover:bg-fg/85"
                  >
                    Download free
                  </a>
                  <a
                    href={site.cloud}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-press
                    className="flex h-10 w-full items-center justify-center rounded-full border border-line bg-bg text-[13.5px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel-2"
                  >
                    Open Acestes Cloud ↗
                  </a>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* More comparisons */}
        <section id="more-comparisons" aria-labelledby="more-title" className="scroll-mt-24 px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="more-title" className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
              More comparisons
            </h2>
            <a
              href="/alternatives"
              className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              <span>View all {alternatives.length} alternatives</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((rel) => (
              <a
                key={rel.slug}
                href={alternativeHref(rel.slug)}
                className="group/rel flex h-full flex-col rounded-2xl border border-line bg-bg p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/40"
              >
                <div className="flex items-center justify-between gap-3">
                  <CompetitorMark item={rel} size="sm" />
                  <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
                    {rel.category}
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-1.5">
                  <h3 className="text-[16.5px] font-medium tracking-[-0.015em] text-fg">Acestes vs {rel.name}</h3>
                  <Icon
                    icon={ArrowRight01Icon}
                    size={15}
                    strokeWidth={2}
                    className="shrink-0 text-subtle transition-all duration-200 group-hover/rel:translate-x-0.5 group-hover/rel:text-fg"
                  />
                </div>
                <p className="mt-1.5 flex-1 text-[13.5px] leading-[1.55] text-muted">{rel.cardSummary}</p>
              </a>
            ))}
          </div>
        </section>
      </Container>
    </article>
  );
}
