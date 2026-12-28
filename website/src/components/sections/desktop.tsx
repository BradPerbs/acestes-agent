import { AppMock } from "../app-mock";
import { DownloadButton } from "../download-button";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

export function Desktop() {
  return (
    <Section id="desktop" label="Desktop app">
      <SectionHeader
        eyebrow="acestes desktop app"
        title="Work with your agent, not around it."
        sub="Review its diffs, approve its commands, open shells beside it and keep its memory, all in one workspace."
        className="pb-12 sm:pb-14"
      >
        <DownloadButton />
      </SectionHeader>

      <div className="matte-card overflow-hidden p-3 sm:p-8">
        <Reveal y={32} start="top 90%">
          <div data-r className="relative mx-auto max-w-[1040px]">
            <AppMock />
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
