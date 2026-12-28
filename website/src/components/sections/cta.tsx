import type { ShapeId } from "@/lib/face/renderer";
import type { SiteLocale } from "@/lib/i18n";
import { StillFace } from "../still-face";
import { DownloadButton } from "../download-button";
import { Container } from "../frame";
import { Reveal } from "../reveal";
import { ButtonLink } from "../ui";

const crew: { from: string; to: string; shape: ShapeId }[] = [
  { from: "#7C3AED", to: "#C084FC", shape: "squircle" },
  { from: "#059669", to: "#34D399", shape: "triangle" },
  { from: "#D97706", to: "#FBBF24", shape: "halo" },
  { from: "#E11D48", to: "#FB7185", shape: "orb" },
  { from: "#307AF0", to: "#38D2F2", shape: "spark" },
];

export function Cta({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  return (
    <section aria-labelledby="cta-title" className="relative py-12 sm:py-20">
      <Container>
        <div className="cta-aura relative overflow-hidden rounded-[32px] px-6 py-20 text-center sm:px-12 sm:py-28">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <i className="cta-orb cta-orb-a" />
            <i className="cta-orb cta-orb-b" />
            <i className="cta-orb cta-orb-c" />
          </div>
          <Reveal className="relative z-10 flex flex-col items-center">
            <div data-r className="flex items-center">
              {crew.map((c, i) => (
                <span
                  key={c.from}
                  className="-ml-2.5 grid size-10 place-items-center rounded-full bg-panel ring-2 ring-bg first:ml-0"
                  style={{ zIndex: crew.length - i }}
                >
                  <StillFace shape={c.shape} from={c.from} to={c.to} size={24} />
                </span>
              ))}
              <span className="-ml-2.5 grid h-10 place-items-center rounded-full bg-panel px-3.5 text-[12.5px] font-medium text-muted ring-2 ring-bg">
                {zh ? "+ 你的" : "+ yours"}
              </span>
            </div>

            <h2
              id="cta-title"
              data-r
              className="mt-7 max-w-[680px] font-display text-[38px] leading-[1.03] font-medium tracking-[-0.04em] text-fg sm:text-[56px]"
            >
              {zh ? "桌面端免费，云端随时开工。" : "Free on your desktop."}
            </h2>

            <p data-r className="mt-4 max-w-[540px] text-[16.5px] leading-relaxed text-muted sm:text-[18px]">
              {zh
                ? "Windows、macOS 与 Linux 永久免费下载，或免费试用 Acestes Cloud 7 天。"
                : "On the Claude, ChatGPT, Gemini or Grok plan you already pay for. Or start a 7-day Cloud trial."}
            </p>

            <div data-r className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <DownloadButton other={false} locale={locale} />
              <ButtonLink href="/cloud" variant="outline" size="lg">
                {zh ? "7 天免费试用云端版" : "Start 7-day Cloud trial"}
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
