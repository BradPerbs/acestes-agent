import { site } from "@/lib/site";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SpaceyardLogo } from "../spaceyard-logo";
import { ButtonLink, Eyebrow } from "../ui";

/** A slim banner for the Spaceyard integration: cloud desktops the agent can work in. */
export function Spaceyard() {
  return (
    <Section id="spaceyard" label="Spaceyard AI Sandboxes">
      <Reveal className="flex flex-col gap-7 px-5 py-9 sm:px-10 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:py-10">
        <div data-r className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-9">
          <a
            href={site.spaceyard}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-fg transition-opacity hover:opacity-80"
          >
            <SpaceyardLogo height={30} />
          </a>
          <span aria-hidden="true" className="hidden h-12 w-px shrink-0 bg-line sm:block" />
          <div>
            <Eyebrow>works with spaceyard</Eyebrow>
            <p className="mt-2.5 max-w-[620px] text-[16px] leading-relaxed text-muted">
              Acestes has built-in support for <span className="font-medium text-fg">Spaceyard AI Sandboxes</span>.
              Start a Linux or Windows cloud desktop from chat and let the agent work there instead of on your own
              machine, with a live screen you can watch or take over.
            </p>
          </div>
        </div>
        <div data-r className="shrink-0">
          <ButtonLink href={site.spaceyard} external variant="outline" arrow>
            spaceyard.dev
          </ButtonLink>
        </div>
      </Reveal>
    </Section>
  );
}
