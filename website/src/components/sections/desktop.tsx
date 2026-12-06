import { AppMock } from "../app-mock";
import { DownloadButton } from "../download-button";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

export function Desktop() {
  return (
    <Section id="desktop" label="Desktop app">
      <SectionHeader
        eyebrow="Acestes desktop app"
        title="Work with your agent, not around it."
        sub="Review its diffs, approve its commands, open shells beside it, and keep its memory, all in one workspace."
      >
        <DownloadButton />
      </SectionHeader>

      <Reveal y={32} start="top 90%">
        <div data-r className="surface-card relative overflow-hidden rounded-[32px] p-3 sm:p-6">
          <div className="relative mx-auto max-w-[1000px]">
            <AppMock />
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
