import { HomeMock } from "../home-mock";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

/**
 * Home, the one prompt box: the replica sends three prompts to three agents,
 * each in a tab behind Home, and each job opens beside the window where it
 * runs: a shell on a server, the mouse and keyboard on another computer, a
 * read-only check across the fleet.
 */
export function Octopus() {
  return (
    <Section id="octopus" label="One prompt box" wide>
      <SectionHeader
        eyebrow="Workspace"
        title={
          <>
            One prompt box.
            <br />
            Any machine, any agent.
          </>
        }
        sub="Route tasks to SSH servers, Windows desktops, or across your fleet. Switch between Coding mode and Bots mode anytime."
      />

      <Reveal y={32} start="top 90%">
        <div data-r className="surface-card relative overflow-hidden rounded-[32px] p-3 sm:p-6">
          <div className="relative mx-auto max-w-[1250px]">
            <HomeMock />
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
