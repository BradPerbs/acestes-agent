import type { ShapeId } from "@/lib/face/renderer";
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

export function Cta() {
  return (
    <section aria-labelledby="cta-title" className="relative py-12 sm:py-18">
      <Container>
        <div className="surface-card relative overflow-hidden rounded-[36px] px-6 py-16 text-center sm:px-12 sm:py-22">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-accent/[0.1] blur-[100px]"
          />

          <Reveal className="relative z-10 flex flex-col items-center">
            <div data-r className="flex items-center">
              {crew.map((c, i) => (
                <span
                  key={c.from}
                  className="-ml-2.5 grid size-11 place-items-center rounded-full border-2 border-panel bg-panel-2 first:ml-0"
                  style={{ zIndex: crew.length - i }}
                >
                  <StillFace shape={c.shape} from={c.from} to={c.to} size={26} />
                </span>
              ))}
              <span className="-ml-2.5 grid h-11 place-items-center rounded-full border-2 border-panel bg-panel-2 px-3.5 font-mono text-[12px] text-muted">
                + yours
              </span>
            </div>

            <h2
              id="cta-title"
              data-r
              className="mt-7 max-w-[560px] text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[46px]"
            >
              Ready to put Acestes on guard?{" "}
              <span className="text-muted">Hand it the next audit.</span>
            </h2>

            <p data-r className="mt-4 max-w-[500px] text-[16px] leading-[1.65] text-muted">
              Download it, point it at your servers and the apps you work in, and it will be there tomorrow knowing what
              happened today.
            </p>

            <div data-r className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <DownloadButton other={false} />
              <ButtonLink href="/cloud" variant="outline" size="lg">
                Explore Acestes Cloud
              </ButtonLink>
            </div>

            <p data-r className="mt-7 font-mono text-[11px] tracking-[0.16em] text-subtle uppercase">
              Desktop Free Forever · Windows · macOS · Linux · Cloud Coming Soon
            </p>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
