import type { ShapeId } from "@/lib/face/renderer";
import type { SiteLocale } from "@/lib/i18n";
import { StillFace } from "../still-face";
import { BlockGrid, type Block } from "../block-grid";
import { DownloadButton } from "../download-button";
import { Container } from "../frame";
import { Reveal } from "../reveal";
import { ButtonLink } from "../ui";

// Ten columns by seven rows; the panel covers columns 3-8, rows 2-6.
const blocks: Block[] = [
  { col: 1, row: 1, span: 2 },
  { col: 5, row: 1, span: 2, angle: 270 },
  { col: 9, row: 1, span: 2, angle: 270 },
  { col: 2, row: 2 },
  { col: 9, row: 2 },
  { col: 1, row: 3, span: 2 },
  { col: 10, row: 3, angle: 270 },
  { col: 1, row: 4 },
  { col: 9, row: 4, span: 2, angle: 270 },
  { col: 2, row: 5 },
  { col: 10, row: 5 },
  { col: 1, row: 6, span: 2 },
  { col: 9, row: 6, angle: 270 },
  { col: 1, row: 7 },
  { col: 3, row: 7, span: 3 },
  { col: 9, row: 7, span: 2, angle: 270 },
];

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
    <section aria-labelledby="cta-title" className="relative">
      <Container className="border-x border-line">
        <div data-glow-area className="relative">
          <BlockGrid cols={10} rows={7} blocks={blocks} tone="mono" className="absolute inset-0 hidden md:grid" />
          <div className="relative md:grid md:grid-cols-10 md:grid-rows-[repeat(7,88px)]">
            <Reveal className="relative z-10 flex flex-col items-center justify-center bg-bg px-5 py-16 text-center md:col-span-6 md:col-start-3 md:row-span-5 md:row-start-2 md:border md:border-line md:py-8">
              <div data-r className="flex items-center">
                {crew.map((c, i) => (
                  <span
                    key={c.from}
                    className="-ml-2.5 grid size-10 place-items-center rounded-full border-2 border-bg bg-panel-2 first:ml-0"
                    style={{ zIndex: crew.length - i }}
                  >
                    <StillFace shape={c.shape} from={c.from} to={c.to} size={24} />
                  </span>
                ))}
                <span className="-ml-2.5 grid h-10 place-items-center rounded-full border-2 border-bg bg-panel-2 px-3 font-mono text-[12px] text-muted">
                  {zh ? "+ 你的" : "+ yours"}
                </span>
              </div>
              <h2
                id="cta-title"
                data-r
                className="mt-7 max-w-[560px] font-display text-[34px] leading-[1.05] font-medium tracking-[-0.035em] sm:text-[44px]"
              >
                {zh ? "把你一直拖着的事交给它。" : "Hand it the work you keep putting off."}
              </h2>
              <p data-r className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-muted">
                {zh
                  ? "Windows、macOS 与 Linux 免费下载，或免费试用 Acestes Cloud 7 天。"
                  : "Free on Windows, macOS and Linux. Or start a 7-day free trial in the cloud."}
              </p>
              <div data-r className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <DownloadButton other={false} locale={locale} />
                <ButtonLink href="/cloud" variant="outline" size="lg">
                  {zh ? "7 天免费试用云端版" : "Start 7-day Cloud trial"}
                </ButtonLink>
              </div>
            </Reveal>
          </div>
        </div>
      </Container>
    </section>
  );
}
