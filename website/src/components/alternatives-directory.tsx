"use client";

import { useMemo, useState } from "react";
import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  ACESTES_MATRIX,
  ALTERNATIVE_CATEGORIES,
  ALTERNATIVES_UPDATED,
  alternativeHref,
  alternatives,
  type AlternativeCategory,
  type AlternativeItem,
} from "@/lib/alternatives-data";
import { site } from "@/lib/site";
import { CompetitorMark } from "./alternative-mark";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { StillFace } from "./still-face";
import { ButtonLink } from "./ui";

function ComparisonCard({ item }: { item: AlternativeItem }) {
  return (
    <a
      href={alternativeHref(item.slug)}
      className="group/alt flex h-full flex-col rounded-2xl border border-line bg-bg p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/40"
    >
      <div className="flex items-center justify-between gap-3">
        <CompetitorMark item={item} size="md" />
        <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
          {item.category}
        </span>
      </div>

      <div className="mt-5 flex items-center gap-1.5">
        <h3 className="text-[17.5px] font-medium tracking-[-0.015em] text-fg">Acestes vs {item.name}</h3>
        <Icon
          icon={ArrowRight01Icon}
          size={15}
          strokeWidth={2}
          className="shrink-0 text-subtle transition-all duration-200 group-hover/alt:translate-x-0.5 group-hover/alt:text-fg"
        />
      </div>

      <p className="mt-2 flex-1 text-[14px] leading-[1.55] text-muted">{item.cardSummary}</p>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line/70 pt-4 text-[12.5px]">
        <span className="text-muted">{item.matrix.startingPrice}</span>
        <span className="font-medium text-accent">Read comparison</span>
      </div>
    </a>
  );
}

export function AlternativesDirectory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AlternativeCategory | "All">("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alternatives.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.maker.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.cardSummary.toLowerCase().includes(q) ||
        item.matrix.startingPrice.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <section aria-labelledby="alternatives-title" className="relative">
      <Container className="border-x border-line bg-bg">
        {/* Breadcrumb + Hero */}
        <div className="border-b border-line px-5 pt-10 pb-12 sm:px-10 sm:pt-12 sm:pb-16 lg:px-12">
          <nav aria-label="Breadcrumb" className="text-[13.5px] text-muted">
            <ol className="flex items-center gap-2">
              <li>
                <a href="/" className="transition-colors hover:text-fg">
                  Home
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">Alternatives</li>
            </ol>
          </nav>

          <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[13px] text-muted">
            <span>Updated {ALTERNATIVES_UPDATED}</span>
            <span aria-hidden="true" className="text-subtle">
              ·
            </span>
            <span>{alternatives.length} comparisons</span>
          </p>

          <h1
            id="alternatives-title"
            className="mt-5 max-w-[1000px] font-display text-[38px] leading-[1.04] font-medium tracking-[-0.035em] sm:text-[52px]"
          >
            <span className="block text-fg">Acestes vs other AI agents.</span>
            <span className="block text-muted">Plain comparisons with the tools people look at beside Acestes.</span>
          </h1>

          <p className="mt-5 max-w-[680px] text-[16.5px] leading-relaxed text-muted">
            Each page compares public docs, pricing, models, local computer use and cloud hosting side by side, and
            says clearly when the other tool is the better fit.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <DownloadButton size="md" other={false} />
            <ButtonLink href={site.cloud} external variant="outline" size="md">
              Open Acestes Cloud ↗
            </ButtonLink>
            <a
              href="#compare-matrix"
              className="inline-flex h-11 items-center px-3 text-[14.5px] font-medium text-muted transition-colors hover:text-fg"
            >
              Jump to full table ↓
            </a>
          </div>
        </div>

        {/* Quick 3-card baseline */}
        <div className="grid gap-px border-b border-line bg-line md:grid-cols-3">
          <div className="bg-bg px-5 py-7 sm:px-9 sm:py-8">
            <p className="text-[13px] font-medium text-accent">Acestes Desktop</p>
            <h2 className="mt-2 text-[19px] font-medium tracking-[-0.015em] text-fg">$0 forever on your PC</h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
              Windows, macOS and Linux. Use your existing Grok, Claude, Codex, Gemini or local models with real screen
              control and SSH servers.
            </p>
          </div>
          <div className="bg-bg px-5 py-7 sm:px-9 sm:py-8">
            <p className="text-[13px] font-medium text-accent">Acestes Cloud</p>
            <h2 className="mt-2 text-[19px] font-medium tracking-[-0.015em] text-fg">From $20/month with AI included</h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
              A persistent Cloud computer in your browser, live screen previews, 24/7 Telegram bots and $50 of GPT 6.3
              Astra, Opus 5.5 or Gemini Neon every month (mix and match).
            </p>
          </div>
          <div className="bg-bg px-5 py-7 sm:px-9 sm:py-8">
            <p className="text-[13px] font-medium text-muted">How we compare</p>
            <h2 className="mt-2 text-[19px] font-medium tracking-[-0.015em] text-fg">Checked against public docs</h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
              Every comparison cites primary announcements and pricing pages checked through {ALTERNATIVES_UPDATED}, not
              invented benchmarks.
            </p>
          </div>
        </div>

        {/* Filter + Cards grid */}
        <div id="all-alternatives" className="border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-[28px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[34px]">
                Pick a comparison
              </h2>
              <p className="mt-1.5 text-[15px] text-muted">
                Browse hosted personal agents, open source runners, and work or coding tools.
              </p>
            </div>

            <label className="relative block w-full md:w-[300px]">
              <span className="sr-only">Search alternatives</span>
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle">
                <Icon icon={Search01Icon} size={16} strokeWidth={1.8} />
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Dots, Muse, OpenClaw..."
                className="h-11 w-full rounded-full border border-line bg-panel pr-4 pl-10 text-[14.5px] text-fg placeholder:text-subtle transition-colors focus:border-fg/35 focus:outline-none"
              />
            </label>
          </div>

          <div role="tablist" aria-label="Filter by category" className="mt-6 flex flex-wrap items-center gap-2">
            {(["All", ...ALTERNATIVE_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              const count = cat === "All" ? alternatives.length : alternatives.filter((a) => a.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "bg-fg text-bg"
                      : "border border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
                  }`}
                >
                  <span>{cat}</span>
                  <span className={`text-[12px] ${active ? "text-bg/70" : "text-subtle"}`}>{count}</span>
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-line bg-panel/40 px-6 py-12 text-center">
              <p className="text-[15px] text-muted">No comparisons match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
                className="mt-4 inline-flex h-9 items-center rounded-full border border-line px-4 text-[13.5px] font-medium text-fg transition-colors hover:bg-panel-2"
              >
                Show all {alternatives.length} comparisons
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <ComparisonCard key={item.slug} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* Full quick-scan comparison matrix */}
        <div id="compare-matrix" className="scroll-mt-20 px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[28px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[34px]">
                All {alternatives.length} agents at a glance
              </h2>
              <p className="mt-1.5 text-[15px] text-muted">
                Starting paid tiers compared with open source and desktop options, checked {ALTERNATIVES_UPDATED}.
              </p>
            </div>
            <a
              href="/pricing"
              className="text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              See Acestes pricing
            </a>
          </div>

          <div className="mt-8 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[820px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-line bg-panel/80">
                  <th scope="col" className="px-5 py-3.5 font-medium text-muted">
                    Product
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-muted">
                    License
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-muted">
                    Runs locally
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-muted">
                    Bring your own AI
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-muted">
                    Starting price
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-medium text-muted">
                    Computer use
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right font-medium text-muted">
                    Guide
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {/* Acestes baseline row */}
                <tr className="bg-accent/[0.07]">
                  <th scope="row" className="px-5 py-4 font-medium text-fg">
                    <span className="inline-flex items-center gap-2.5">
                      <span className="inline-grid size-7 place-items-center rounded-lg border border-accent/30 bg-bg">
                        <StillFace shape="squircle" from="#7C3AED" to="#C084FC" size={18} />
                      </span>
                      <span>Acestes</span>
                    </span>
                  </th>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.license}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.runsLocally}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.bringYourOwnAi}</td>
                  <td className="px-4 py-4 font-medium text-fg">{ACESTES_MATRIX.startingPrice}</td>
                  <td className="px-4 py-4 text-fg">{ACESTES_MATRIX.computerUse}</td>
                  <td className="px-5 py-4 text-right">
                    <a href="/pricing" className="font-medium text-accent hover:underline">
                      Plans →
                    </a>
                  </td>
                </tr>

                {alternatives.map((item) => (
                  <tr key={item.slug} className="transition-colors hover:bg-panel/40">
                    <th scope="row" className="px-5 py-4 font-medium text-fg">
                      <a
                        href={alternativeHref(item.slug)}
                        className="inline-flex items-center gap-2.5 transition-colors hover:text-accent"
                      >
                        <CompetitorMark item={item} size="sm" />
                        <span>{item.name}</span>
                      </a>
                    </th>
                    <td className="px-4 py-4 text-muted">{item.matrix.license}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.runsLocally}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.bringYourOwnAi}</td>
                    <td className="px-4 py-4 text-fg/90">{item.matrix.startingPrice}</td>
                    <td className="px-4 py-4 text-muted">{item.matrix.computerUse}</td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <a
                        href={alternativeHref(item.slug)}
                        className="font-medium text-muted transition-colors hover:text-fg"
                      >
                        Compare →
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Container>
    </section>
  );
}
