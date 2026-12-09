import { Section } from "./frame";
import { SectionHeader } from "./section-header";
import { VoiceMock } from "./voice-mock";

export function ScreenAndVoice() {
  return (
    <Section id="computer-use" label="Uses your apps">
      <SectionHeader
        eyebrow="your apps"
        title="Uses your apps like you do."
        sub="It clicks, types and fills in forms in any app, and stops the moment you touch the mouse."
        className="border-b border-line"
      />

      <div className="relative overflow-hidden px-3 py-10 sm:px-8 sm:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:linear-gradient(to_bottom,transparent,#000_70%)] [background-size:16px_16px]"
        />
        <div className="relative mx-auto max-w-[1120px]">
          <VoiceMock />
        </div>
      </div>
    </Section>
  );
}
