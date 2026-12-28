import type { SiteLocale } from "@/lib/i18n";
import { Section } from "./frame";
import { VoiceMock } from "./voice-mock";

export function ScreenAndVoice({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <Section id="computer-use" label={zh ? "像你一样使用桌面应用" : "Uses your apps"}>
      <div className="mb-10 max-w-[820px] sm:mb-12">
        <h2 className="font-display text-[36px] leading-[1.04] font-medium tracking-[-0.035em] sm:text-[48px]">
          <span className="block text-fg">{zh ? "像你一样操作桌面软件。" : "Uses your apps like you do."}</span>
          <span className="block text-muted">
            {zh
              ? "按住说话或直接派发任务，一动鼠标立刻让出控制。"
              : "Clicks, types and fills forms on screen, and pauses the moment you move the mouse."}
          </span>
        </h2>
      </div>

      <div className="matte-card overflow-hidden p-3 sm:p-6">
        <div className="relative mx-auto max-w-[1160px]">
          <VoiceMock />
        </div>
      </div>
    </Section>
  );
}
