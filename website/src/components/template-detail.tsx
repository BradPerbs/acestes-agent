"use client";

import { useState } from "react";
import { ArrowRight01Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import {
  FACE_SCALE,
  TEMPLATE_TOOLS,
  type BotTemplate,
} from "@/lib/bot-templates";
import { localePath, ROLES_ZH, type SiteLocale } from "@/lib/i18n";
import { DownloadButton } from "./download-button";
import { Container } from "./frame";
import { Icon } from "./icon";
import { LiveFace } from "./live-face";
import { TemplateToolIcon } from "./template-tool-icon";
import { ButtonLink } from "./ui";

export function TemplateDetail({
  template,
  related,
  locale = "en",
}: {
  template: BotTemplate;
  related: BotTemplate[];
  locale?: SiteLocale;
}) {
  const zh = locale === "zh";
  const zhItem = zh ? ROLES_ZH.templates[template.slug] : null;
  const title = zhItem?.title ?? template.title;
  const summary = zhItem?.summary ?? template.summary;
  const categoryLabel = zh ? (ROLES_ZH.categories[template.category] ?? template.category) : template.category;
  const [copied, setCopied] = useState(false);

  const copyRules = () => {
    navigator.clipboard?.writeText(template.starterRules).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const heroFaceSize = Math.round(216 * FACE_SCALE[template.shape]);

  return (
    <article className="relative">
      <Container>
        {/* Breadcrumb */}
        <div className="px-5 pt-8 sm:px-10 sm:pt-10 lg:px-12">
          <nav aria-label={zh ? "面包屑导航" : "Breadcrumb"} className="text-[13.5px] text-muted">
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <a href={localePath(locale, "/")} className="transition-colors hover:text-fg">
                  {zh ? "首页" : "Home"}
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li>
                <a href={localePath(locale, "/templates")} className="transition-colors hover:text-fg">
                  {zh ? "模板" : "Templates"}
                </a>
              </li>
              <li aria-hidden="true" className="text-subtle">
                /
              </li>
              <li className="text-fg">{title}</li>
            </ol>
          </nav>
        </div>

        {/* Hero split: copy left, large floating interactive 3D face right */}
        <div className="grid grid-cols-1 items-center gap-10 border-b border-line px-5 pt-8 pb-14 sm:px-10 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16 lg:px-12">
          <div className="max-w-[600px]">
            <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-muted">
              <span className="rounded-full border border-line bg-panel px-3 py-1 font-medium text-fg">
                {categoryLabel}
              </span>
              <span>{zh ? "专为 Acestes 打造" : "Built for Acestes"}</span>
            </div>

            <h1 className="mt-5 font-display text-[40px] leading-[1.03] font-medium tracking-[-0.035em] text-fg sm:text-[54px]">
              {title}
            </h1>

            <p className="mt-5 text-[17px] leading-[1.6] text-muted sm:text-[18px]">{summary}</p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <DownloadButton size="md" other={false} locale={locale} />
              <ButtonLink href={localePath(locale, "/cloud")} variant="outline" size="md">
                {zh ? "Acestes Cloud 云端版" : "Acestes Cloud"}
              </ButtonLink>
            </div>
          </div>

          <div className="relative grid min-h-[260px] w-full place-items-center py-4 lg:justify-self-end">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 size-60 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.16] blur-3xl"
              style={{ background: template.from }}
            />
            <span className="agent-float relative grid place-items-center">
              <LiveFace shape={template.shape} from={template.from} to={template.to} size={heroFaceSize} />
            </span>
          </div>
        </div>

        {/* Works best with + How it starts */}
        <div className="grid grid-cols-1 gap-12 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:px-12">
          <div>
            <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
              {zh ? "适用工具" : "Works best with"}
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
              {zh
                ? "其他同类工具也同样适用。由你决定这个机器人能访问哪些电脑、服务器和账号，以及操作前是否需要你确认。"
                : "Any similar tool works too. You pick which computers, servers and accounts this agent can touch, and whether it asks first or runs on its own."}
            </p>
          </div>

          <div>
            <h2 className="font-display text-[24px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[28px]">
              {zh ? "快速上手" : "How it starts"}
            </h2>
            <p className="mt-3 text-[15px] text-muted">
              {zh
                ? "打开 Acestes 桌面端，一分钟内即可为新机器人配置好这份角色。"
                : "Open Acestes Desktop, then give a new agent this role in under a minute."}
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
              {zh ? "它能帮你处理什么" : "What it takes care of"}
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
                {zh ? "初始规则" : "Starter rules"}
              </h2>
              <button
                type="button"
                onClick={copyRules}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-bg px-3.5 text-[13px] font-medium text-fg transition-colors hover:border-fg/30 hover:bg-panel-2"
              >
                <Icon icon={copied ? Tick02Icon : Copy01Icon} size={14} strokeWidth={2} />
                <span>{copied ? (zh ? "已复制" : "Copied") : zh ? "复制规则" : "Copy rules"}</span>
              </button>
            </div>
            <p className="mt-2 text-[14.5px] text-muted">
              {zh
                ? "直接粘贴到 Acestes 里的机器人指令中，并按你的实际环境修改。"
                : "Paste this into your agent's instructions in Acestes and edit any line to match your setup."}
            </p>

            <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-term-bg text-term-fg">
              <div className="flex items-center justify-between border-b border-white/10 bg-term-bar px-4 py-2.5 text-[12px] text-term-muted">
                <span>{template.slug}.md</span>
                <span>{zh ? "机器人指令" : "Agent instructions"}</span>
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
              {zh ? "认识更多机器人" : "Meet a few more agents"}
            </h2>
            <a
              href={localePath(locale, "/templates")}
              className="text-[14.5px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              {zh ? "返回全部模板" : "Back to templates"}
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {related.map((item, i) => {
              const faceSize = Math.round(58 * FACE_SCALE[item.shape]);
              const zhRel = zh ? ROLES_ZH.templates[item.slug] : null;
              return (
                <a
                  key={item.slug}
                  href={localePath(locale, `/templates/${item.slug}`)}
                  className="group/rel flex h-full flex-col rounded-2xl border border-line bg-bg p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/25 hover:bg-panel/40"
                >
                  <div className="flex h-16 items-center">
                    <span
                      className="agent-float inline-grid place-items-center"
                      style={{ animationDelay: `${-(i * 0.9)}s` }}
                    >
                      <LiveFace
                        shape={item.shape}
                        from={item.from}
                        to={item.to}
                        size={faceSize}
                        delay={0.05 + i * 0.08}
                      />
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5">
                    <h3 className="text-[17px] font-medium tracking-[-0.015em] text-fg">{zhRel?.title ?? item.title}</h3>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={15}
                      strokeWidth={2}
                      className="text-subtle transition-all duration-200 group-hover/rel:translate-x-0.5 group-hover/rel:text-fg"
                    />
                  </div>

                  <p className="mt-2 flex-1 text-[14px] leading-[1.55] text-muted">{zhRel?.summary ?? item.summary}</p>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
                    <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
                      {zh ? (ROLES_ZH.categories[item.category] ?? item.category) : item.category}
                    </span>
                    <span className="flex items-center gap-2 text-subtle" aria-label={zh ? ROLES_ZH.worksBestWith : "Works best with"}>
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
