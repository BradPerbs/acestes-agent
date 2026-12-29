import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { botTemplates, FACE_SCALE, TEMPLATE_TOOLS } from "@/lib/bot-templates";
import { localePath, ROLES_ZH, type SiteLocale } from "@/lib/i18n";
import { Section } from "../frame";
import { Icon } from "../icon";
import { LiveFace } from "../live-face";
import { TemplateToolIcon } from "../template-tool-icon";
import { ButtonLink } from "../ui";

/**
 * Roles: borderless matte cards with live animated 3D agent faces
 * linking to each template page at /templates/<slug>.
 */
export function Roles({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <Section id="roles" label={zh ? ROLES_ZH.sectionLabel : "Agent templates"}>
      <div className="mb-10 flex flex-col justify-between gap-6 sm:mb-12 lg:flex-row lg:items-end">
        <div className="max-w-[880px]">
          <h2 className="font-display text-[36px] leading-[1.04] font-medium tracking-[-0.035em] sm:text-[48px]">
            <span className="block text-fg">{zh ? ROLES_ZH.heading1 : "Give each agent a job."}</span>
            <span className="block text-muted">
              {zh ? ROLES_ZH.heading2 : "Each one gets its own name, memory and rules."}
            </span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href={localePath(locale, "/templates")} variant="outline" size="md" arrow>
            {zh ? ROLES_ZH.cta : "View templates"}
          </ButtonLink>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {botTemplates.map((t, i) => {
          const faceSize = Math.round(98 * FACE_SCALE[t.shape]);
          const zhItem = zh ? ROLES_ZH.templates[t.slug] : null;
          const title = zhItem?.title ?? t.title;
          const summary = zhItem?.summary ?? t.summary;
          const category = zh ? (ROLES_ZH.categories[t.category] ?? t.category) : t.category;
          return (
            <a
              key={t.slug}
              href={localePath(locale, `/templates/${t.slug}`)}
              className="matte-card-interactive group/r flex items-center gap-5 p-5 sm:gap-6 sm:p-6"
            >
              <div className="relative grid size-[96px] shrink-0 place-items-center sm:size-[112px]">
                <span
                  className="agent-float relative grid place-items-center"
                  style={{ animationDelay: `${-(i * 0.85)}s` }}
                >
                  <LiveFace
                    shape={t.shape}
                    from={t.from}
                    to={t.to}
                    size={faceSize}
                    delay={0.08 + i * 0.06}
                  />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[17.5px] font-medium tracking-[-0.015em] text-fg">{title}</h3>
                  <Icon
                    icon={ArrowRight01Icon}
                    size={15}
                    strokeWidth={2}
                    className="shrink-0 text-subtle transition-all duration-200 group-hover/r:translate-x-0.5 group-hover/r:text-fg"
                  />
                </div>
                <p className="mt-1.5 max-w-[40ch] text-[14.5px] leading-[1.55] text-muted">{summary}</p>
                <div className="mt-3.5 flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-control px-2.5 py-0.5 text-[12px] font-medium text-muted">
                    {category}
                  </span>
                  <span
                    className="flex items-center gap-2 text-subtle"
                    aria-label={zh ? ROLES_ZH.worksBestWith : "Works best with"}
                  >
                    {t.tools.map((tool) => (
                      <span key={tool} title={TEMPLATE_TOOLS[tool].label} className="inline-flex items-center">
                        <TemplateToolIcon tool={tool} size={13} />
                      </span>
                    ))}
                  </span>
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </Section>
  );
}
