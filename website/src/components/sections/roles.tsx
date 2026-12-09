import type { ShapeId } from "@/lib/face/renderer";
import { Section } from "../frame";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";
import { StillFace } from "../still-face";

/**
 * Roles: one agent per job, each a 3D face of its own, a name for the job and
 * one line on what it does. Every card is the same size: a fixed stage with
 * the face centred in it, each shape scaled so they read as one size.
 */

type Role = { title: string; line: string; shape: ShapeId; from: string; to: string };

const roles: Role[] = [
  { title: "IT Helpdesk", line: "Fixes printers, passwords and slow PCs.", shape: "squircle", from: "#7C3AED", to: "#C084FC" },
  { title: "Server Caretaker", line: "Keeps your servers updated and running.", shape: "triangle", from: "#059669", to: "#34D399" },
  { title: "Night Watch", line: "Keeps an eye on everything overnight.", shape: "halo", from: "#D97706", to: "#FBBF24" },
  { title: "Backup Checker", line: "Makes sure every backup ran and restores.", shape: "orb", from: "#E11D48", to: "#FB7185" },
  { title: "Website Minder", line: "Checks your site is up and fast.", shape: "spark", from: "#307AF0", to: "#38D2F2" },
  { title: "Coding Agent", line: "Makes code changes and runs the tests.", shape: "hex", from: "#DB2777", to: "#F472B6" },
  { title: "Office Assistant", line: "Fills in forms in your boring apps.", shape: "clover", from: "#0D9488", to: "#5EEAD4" },
  { title: "Morning Briefing", line: "Sends you what happened overnight.", shape: "pebble", from: "#EA580C", to: "#FDBA74" },
];

/** Canvas size per shape, so each face fills about the same space in the stage. */
const SIZE: Record<ShapeId, number> = {
  squircle: 92,
  triangle: 80,
  halo: 86,
  orb: 94,
  spark: 86,
  hex: 80,
  clover: 100,
  pebble: 86,
  arch: 88,
  diamond: 84,
};

export function Roles() {
  return (
    <Section id="roles" label="Roles">
      <SectionHeader
        eyebrow="roles"
        title="Give each agent a job."
        sub="Each one gets its own name, memory and rules."
        className="border-b border-line"
      />

      <Reveal
        className="grid gap-3 px-4 py-8 sm:grid-cols-2 sm:px-8 sm:py-10 lg:grid-cols-4"
        stagger={0.05}
        y={18}
      >
        {roles.map((r) => (
          <article
            key={r.title}
            data-r
            className="group/r flex flex-col overflow-hidden rounded-2xl border border-line bg-panel/40 transition-colors duration-300 hover:border-fg/20 sm:aspect-[5/4]"
          >
            <div className="relative grid min-h-[132px] flex-1 place-items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:radial-gradient(closest-side,#000,transparent)] [background-size:12px_12px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.16] blur-2xl transition-opacity duration-500 group-hover/r:opacity-30"
                style={{ background: r.from }}
              />
              <span className="relative grid size-[100px] place-items-center transition-transform duration-300 ease-out group-hover/r:-translate-y-1">
                <StillFace shape={r.shape} from={r.from} to={r.to} size={SIZE[r.shape]} />
              </span>
            </div>
            <div className="px-5 pt-4 pb-5">
              <h3 className="text-[16.5px] font-medium tracking-[-0.01em]">{r.title}</h3>
              <p className="mt-1 text-[14px] leading-snug text-muted">{r.line}</p>
            </div>
          </article>
        ))}
      </Reveal>
    </Section>
  );
}
