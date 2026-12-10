import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { botTemplates, FACE_SCALE, TEMPLATE_TOOLS } from "@/lib/bot-templates";
import { Section } from "../frame";
import { Icon } from "../icon";
import { StillFace } from "../still-face";
import { TemplateToolIcon } from "../template-tool-icon";
import { ButtonLink } from "../ui";

/**
 * Roles: open 2-column editorial layout inspired by Devin Bots.
 * Each agent has a clean square portrait stage beside plain-language copy
 * and links directly to its own template page at /templates/<slug>.
 */
export function Roles() {
  return (
    <Section id="roles" label="Agent templates">
      <div className="flex flex-col justify-between gap-6 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:px-12">
        <div className="max-w-[960px]">
          <h2 className="font-display text-[32px] leading-[1.06] font-medium tracking-[-0.03em] sm:text-[42px]">
            <span className="block text-fg">Give each agent a job.</span>
            <span className="block text-muted">Each one gets its own name, memory and rules.</span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href="/templates" variant="outline" size="md" arrow>
            View templates
          </ButtonLink>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-12 gap-y-10 px-5 py-10 sm:px-10 sm:py-14 lg:grid-cols-2 lg:gap-x-16 lg:gap-y-12 lg:px-12">
        {botTemplates.map((t) => {
          const faceSize = Math.round(104 * FACE_SCALE[t.shape]);
          return (
            <a
              key={t.slug}
              href={`/templates/${t.slug}`}
              className="group/r flex items-start gap-5 transition-transform duration-200 ease-out hover:-translate-y-0.5 sm:gap-7"
            >
              <div className="relative grid size-[112px] shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-panel transition-colors duration-300 group-hover/r:border-fg/25 sm:size-[156px]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:radial-gradient(closest-side,#000,transparent)] [background-size:12px_12px]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.15] blur-2xl transition-opacity duration-500 group-hover/r:opacity-30"
                  style={{ background: t.from }}
                />
                <span className="relative grid place-items-center transition-transform duration-300 ease-out group-hover/r:-translate-y-1 group-hover/r:scale-[1.03]">
                  <StillFace shape={t.shape} from={t.from} to={t.to} size={faceSize} />
                </span>
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[17px] font-medium tracking-[-0.015em] text-fg">{t.title}</h3>
                  <Icon
                    icon={ArrowRight01Icon}
                    size={15}
                    strokeWidth={2}
                    className="shrink-0 text-subtle transition-all duration-200 group-hover/r:translate-x-0.5 group-hover/r:text-fg"
                  />
                </div>
                <p className="mt-1.5 max-w-[38ch] text-[14.5px] leading-[1.55] text-muted">{t.summary}</p>
                <div className="mt-3.5 flex flex-wrap items-center gap-3">
                  <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
                    {t.category}
                  </span>
                  <span className="flex items-center gap-2 text-subtle" aria-label="Works best with">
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
