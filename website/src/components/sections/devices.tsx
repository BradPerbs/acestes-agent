import { DevicesMock } from "../devices-mock";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

export function Devices() {
  return (
    <Section id="devices" label="Devices">
      <SectionHeader
        eyebrow="Devices"
        title="All your computers. One fleet."
        sub="Link your PCs and Windows servers with a pairing code. Shared memory, shared inventory, instant task handoff."
      />

      <Reveal y={32} start="top 90%">
        <div data-r className="surface-card relative overflow-hidden rounded-[32px] p-3 sm:p-6">
          <div className="relative mx-auto max-w-[1000px]">
            <DevicesMock />
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
