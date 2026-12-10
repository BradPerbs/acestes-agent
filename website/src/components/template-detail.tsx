"use client";

import { useState } from "react";
import { ArrowRight01Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  FACE_SCALE,
  TEMPLATE_TOOLS,
  type BotTemplate,
} from "@/lib/bot-templates";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { LiveFace } from "./live-face";
import { StillFace } from "./still-face";
import { TemplateToolIcon } from "./template-tool-icon";
import { ButtonLink } from "./ui";

export function TemplateDetail({
  template,
  related,
}: {
  template: BotTemplate;
  related: BotTemplate[];
}) {
  const [copied, setCopied] = useState(false);

  const copyRules = () => {
    navigator.clipboard?.writeText(template.starterRules).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const heroFaceSize = Math.round(188 * FACE_SCALE[template.shape]);

  return (
    <article className="relative">
      <Container className="border-x border-line bg-bg">
        {/* Breadcrumb */}
        <div className="px-5 pt-8 sm:px-10 sm:pt-10 lg:px-12">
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
                <a href="/templates" className="transition-colors hover:text-fg">
                  Templates
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">{template.title}</li>
            </ol>
          </nav>
        </div>

        {/* Hero split: copy left, large interactive 3D face right */}
        <div className="grid grid-cols-1 items-center gap-10 border-b border-line px-5 pt-8 pb-14 sm:px-10 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-16 lg:px-12">
          <div className="max-w-[600px]">
            <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-muted">
              <span className="rounded-full border border-line bg-panel px-3 py-1 font-medium text-fg">
                {template.category}
              </span>
              <span>Built for Acestes</span>
            </div>

            <h1 className="mt-5 font-display text-[40px] leading-[1.03] font-medium tracking-[-0.035em] text-fg sm:text-[54px]">
              {template.title}
            </h1>

            <p className="mt-5 text-[17px] leading-[1.6] text-muted sm:text-[18px]">{template.summary}</p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <DownloadButton size="md" other={false} />
              <ButtonLink href="/cloud" variant="outline" size="md">
                Acestes Cloud
              </ButtonLink>
            </div>
          </div>

          <div className="relative grid aspect-square w-full max-w-[420px] place-items-center overflow-hidden rounded-2xl border border-line bg-panel lg:justify-self-end">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:radial-gradient(closest-side,#000,transparent)] [background-size:14px_14px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.18] blur-3xl"
              style={{ background: template.from }}
            />
            <div className="relative grid place-items-center">
              <LiveFace shape={template.shape} from={template.from} to={template.to} size={heroFaceSize} />
            </div>
          </div>
        </div>

        {/* Works best with + How it starts */}
        <div className="grid grid-cols-1 gap-12 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:px-12">
          <div>
            <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
              Works best with
            </h2>

            <ul className="mt-6 flex flex-wrap gap-3">
              {template.tools.map((tool) => (
                <li
                  key={tool}
                  className="inline-flex items-center gap-2.5 rounded-full border border-line bg-panel px-4 py-2 text-[14.5px] font-medium text-fg"
                >
                  <TemplateToolIcon tool={tool} size={17} color className="shrink-0" />
                  <span>{TEMPLATE_TOOLS[tool].label}</span>
                </li>
              ))}
            </ul>

            <p className="mt-6 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
              Any similar tool works too. You pick which computers, servers and accounts this agent can touch, and
              whether it asks first or runs on its own.
            </p>
          </div>

          <div>
            <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
              How it starts
            </h2>
            <p className="mt-3 text-[15px] text-muted">
              Open Acestes Desktop, then give a new agent this role in under a minute.
            </p>
            <ol className="mt-6 space-y-4">
              {template.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-3.5 text-[15px] leading-relaxed text-fg">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-line bg-panel font-mono text-[12px] text-muted">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* What it handles + copyable starter rules */}
        <div className="grid grid-cols-1 gap-12 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:px-12">
          <div>
            <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
              What it takes care of
            </h2>
            <ul className="mt-6 space-y-3.5">
              {template.handles.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[15px] leading-relaxed text-muted">
                  <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                    <Icon icon={Tick02Icon} size={12} strokeWidth={2.4} />
                  </span>
                  <span className="text-fg/90">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
                Starter rules
              </h2>
              <button
                type="button"
                onClick={copyRules}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-bg px-3.5 text-[13px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel-2"
              >
                <Icon icon={copied ? Tick02Icon : Copy01Icon} size={14} strokeWidth={2} />
                <span>{copied ? "Copied" : "Copy rules"}</span>
              </button>
            </div>
            <p className="mt-2 text-[14.5px] text-muted">
              Paste this into your agent&apos;s instructions in Acestes and edit any line to match your setup.
            </p>

            <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-term-bg text-term-fg">
              <div className="flex items-center justify-between border-b border-white/10 bg-term-bar px-4 py-2.5 text-[12px] text-term-muted">
                <span>{template.slug}.md</span>
                <span>Agent instructions</span>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-[1.65] whitespace-pre-wrap text-term-fg/90">
                {template.starterRules}
              </pre>
            </div>
          </div>
        </div>

        {/* Meet a few more agents */}
        <div className="px-5 py-12 sm:px-10 sm:py-16 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[26px] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[32px]">
              Meet a few more agents
            </h2>
            <a
              href="/templates"
              className="text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              Back to templates
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {related.map((item) => {
              const faceSize = Math.round(44 * FACE_SCALE[item.shape]);
              return (
                <a
                  key={item.slug}
                  href={`/templates/${item.slug}`}
                  className="group/rel flex h-full flex-col rounded-2xl border border-line bg-bg p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/40"
                >
                  <div className="relative grid size-14 place-items-center overflow-hidden rounded-xl border border-line bg-panel">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-20 blur-xl transition-opacity duration-300 group-hover/rel:opacity-35"
                      style={{ background: item.from }}
                    />
                    <span className="relative grid place-items-center">
                      <StillFace shape={item.shape} from={item.from} to={item.to} size={faceSize} />
                    </span>
                  </div>

                  <div className="mt-5 flex items-center gap-1.5">
                    <h3 className="text-[17px] font-medium tracking-[-0.015em] text-fg">{item.title}</h3>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={15}
                      strokeWidth={2}
                      className="text-subtle transition-all duration-200 group-hover/rel:translate-x-0.5 group-hover/rel:text-fg"
                    />
                  </div>

                  <p className="mt-2 flex-1 text-[14px] leading-[1.55] text-muted">{item.summary}</p>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
                    <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
                      {item.category}
                    </span>
                    <span className="flex items-center gap-2 text-subtle" aria-label="Works best with">
                      {item.tools.map((tool) => (
                        <span key={tool} title={TEMPLATE_TOOLS[tool].label} className="inline-flex items-center">
                          <TemplateToolIcon tool={tool} size={14} />
                        </span>
                      ))}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </Container>
    </article>
  );
}
