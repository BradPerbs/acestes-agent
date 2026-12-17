import type { SiteLocale } from "@/lib/i18n";
import { Section } from "./frame";
import { SectionHeader } from "./section-header";
import { VoiceMock } from "./voice-mock";

export function ScreenAndVoice({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <Section id="computer-use" label={zh ? "像你一样使用桌面应用" : "Uses your apps"}>
      <SectionHeader
        eyebrow={zh ? "你的应用" : "your apps"}
        title={zh ? "像你一样操作桌面软件。" : "Uses your apps like you do."}
        sub={
          zh
            ? "能在任意软件里点击、输入和填表，只要你一动鼠标就会立刻让出控制。"
            : "It clicks, types and fills in forms in any app, and stops the moment you touch the mouse."
        }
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
