import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { site } from "@/lib/site";
import { Section } from "../frame";
import { Icon } from "../icon";
import { PlanCards } from "../pricing-page";
import { SectionHeader } from "../section-header";

/** The same three plans as /pricing, with a way through to the full comparison. */
export function Pricing() {
  return (
    <Section id="download" label="Pricing and downloads">
      <SectionHeader
        eyebrow="pricing"
        title="Free on desktop. Coming soon in the cloud."
        className="border-b border-line"
      />

      <div className="px-4 py-10 sm:px-8 sm:py-14">
        <PlanCards />

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a
            href="/pricing"
            data-hover
            data-press
            className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-6 text-[14.5px] font-medium text-fg transition-colors hover:border-fg/35 hover:bg-panel-2"
          >
            <span>Compare all plans</span>
            <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} nudge="x" />
          </a>
          <a href={site.latest} target="_blank" rel="noopener noreferrer" className="text-[14px] text-muted hover:text-fg">
            All downloads ↗
          </a>
        </div>
      </div>
    </Section>
  );
}
