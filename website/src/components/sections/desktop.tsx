import type { SiteLocale } from "@/lib/i18n";
import { AppMock } from "../app-mock";
import { DownloadButton } from "../download-button";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

export function Desktop({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <Section id="desktop" label={zh ? "桌面端应用" : "Desktop app"}>
      <SectionHeader
        eyebrow={zh ? "acestes 桌面端" : "acestes desktop app"}
        title={zh ? "与你的智能体并肩工作，而非绕着它转。" : "Work with your agent, not around it."}
        sub={
          zh
            ? "在同一个工作区里查看代码改动、批准命令、并行打开终端，并沉淀它的持久记忆。"
            : "Review its diffs, approve its commands, open shells beside it and keep its memory, all in one workspace."
        }
        className="pb-12 sm:pb-14"
      >
        <DownloadButton locale={locale} />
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
