import type { BrandName } from "@/lib/brand-paths";
import type { ShapeId } from "@/lib/face/renderer";
import { Section } from "../frame";
import { BrandIcon } from "../icon";
import { LiveFace } from "../live-face";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";

type Agent = {
  name: string;
  role: string;
  shape: ShapeId;
  from: string;
  to: string;
  runtime: string;
  brand: BrandName;
  approval: string;
  kit: string;
  notes: string;
};

const agents: Agent[] = [
  {
    name: "Ace",
    role: "incident response",
    shape: "squircle",
    from: "#7C3AED",
    to: "#C084FC",
    runtime: "Claude Code",
    brand: "claude",
    approval: "Asks for changes",
    kit: "14 hosts · 3 keys · github, grafana",
    notes: "128 notes",
  },
  {
    name: "Palinurus",
    role: "homelab",
    shape: "triangle",
    from: "#059669",
    to: "#34D399",
    runtime: "Codex",
    brand: "openai",
    approval: "Never asks",
    kit: "4 hosts · proxmox · ~/infra",
    notes: "57 notes",
  },
  {
    name: "Achates",
    role: "read-only auditor",
    shape: "halo",
    from: "#D97706",
    to: "#FBBF24",
    runtime: "Local model",
    brand: "ollama",
    approval: "Reads and reports",
    kit: "20 hosts · no write access",
    notes: "33 notes",
  },
];

export function Team() {
  return (
    <Section id="team" label="A team of agents">
      <SectionHeader
        eyebrow="A team of agents"
        title="One for incidents. One for the homelab. One that only reads."
        sub="Each has its own name, 3D face, color, memory, inventory, and rules. Switch between Coding mode and Bots mode anytime."
      />
      <Reveal className="grid gap-5 md:grid-cols-3" stagger={0.09} y={24}>
        {agents.map((a, i) => (
          <article
            key={a.name}
            data-r
            className="surface-card group/a relative flex flex-col overflow-hidden rounded-[28px] transition-colors hover:border-fg/15"
          >
            {/* Stage: the agent's live 3D abstract face */}
            <div className="relative flex h-[220px] items-center justify-center overflow-hidden bg-panel-2/50">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 size-52 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.16] blur-3xl transition-opacity duration-500 group-hover/a:opacity-30"
                style={{ background: a.from }}
              />
              <LiveFace
                shape={a.shape}
                from={a.from}
                to={a.to}
                size={136}
                delay={0.15 + i * 0.16}
                className="relative"
              />
              <span className="absolute top-4 right-4 rounded-full border border-line bg-bg/80 px-3 py-1 font-mono text-[11px] text-muted backdrop-blur-md">
                {a.role}
              </span>
            </div>

            <div className="flex flex-1 flex-col p-6 sm:p-7">
              <h3 className="flex items-center gap-2.5 text-[23px] font-medium tracking-[-0.02em]">
                <span className="size-2.5 rounded-full" style={{ background: a.from }} />
                {a.name}
              </h3>
              <dl className="mt-5 divide-y divide-line text-[13.5px]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted">Runtime</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-fg">
                    <BrandIcon name={a.brand} size={13} />
                    {a.runtime}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted">Approval</dt>
                  <dd className="text-fg">{a.approval}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted">Inventory</dt>
                  <dd className="truncate text-right text-fg">{a.kit}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 pt-2.5">
                  <dt className="text-muted">Memory</dt>
                  <dd className="text-fg">{a.notes}</dd>
                </div>
              </dl>
            </div>
          </article>
        ))}
      </Reveal>
    </Section>
  );
}
