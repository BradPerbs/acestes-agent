import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { localePath, type SiteLocale } from "@/lib/i18n";
import { site } from "@/lib/site";
import { Section } from "../frame";
import { Icon } from "../icon";
import { PlanCards } from "../pricing-page";
import { SectionHeader } from "../section-header";

/** The same three plans as /pricing, with a way through to the full comparison. */
export function Pricing({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <Section id="download" label={zh ? "定价与下载" : "Pricing and downloads"}>
      <SectionHeader
        title={zh ? "桌面端免费，云端随时可用。" : "Free on desktop. Ready in the cloud."}
        sub={
          zh
            ? "云端 Pro 享 7 天免费试用，桌面端永久免费使用。"
            : "Start Cloud Pro with a 7-day free trial, or run Desktop free forever."
        }
      />

      <div>
        <PlanCards locale={locale} />

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a
            href={localePath(locale, "/pricing")}
            data-hover
            data-press
            className="inline-flex h-11 items-center gap-2 rounded-full bg-control px-6 text-[14.5px] font-medium text-fg transition-colors hover:bg-control-hover"
          >
            <span>{zh ? "对比全部套餐" : "Compare all plans"}</span>
            <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} nudge="x" />
          </a>
          <a href={site.latest} target="_blank" rel="noopener noreferrer" className="text-[14px] text-muted transition-colors hover:text-fg">
            {zh ? "全部安装包 ↗" : "All downloads ↗"}
          </a>
        </div>
      </div>
    </Section>
  );
}
