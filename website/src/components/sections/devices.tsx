import { DevicesMock } from "../devices-mock";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

export function Devices() {
  return (
    <Section id="devices" label="Devices">
      <SectionHeader
        eyebrow="devices"
        title="All your computers. One fleet."
        sub="Link your PCs and Windows servers with a pairing code. Shared memory, shared inventory, instant task handoff."
        className="pb-10 sm:pb-12"
      />

      <div className="relative overflow-hidden px-3 pt-12 pb-10 sm:px-10 sm:pb-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-120px] left-1/2 h-[360px] w-[85%] -translate-x-1/2 rounded-full bg-black/[0.07] blur-[110px] dark:bg-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:linear-gradient(to_bottom,transparent,#000_60%)] [background-size:16px_16px]"
        />
        <Reveal y={32} start="top 90%">
          <div data-r className="relative mx-auto max-w-[1000px]">
            <DevicesMock />
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
