"use client";

import { useState } from "react";
import {
  Alert02Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  KanbanIcon,
  Link01Icon,
  PlayIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { Section } from "../frame";
import { Icon } from "../icon";
import { StillFace } from "../still-face";
import { ButtonLink } from "../ui";

type TaskStatus = "queued" | "running" | "blocked" | "done";

type TaskBot = {
  id: string;
  name: string;
  shape: ShapeId;
  from: string;
  to: string;
};

type DemoTask = {
  id: string;
  title: string;
  status: TaskStatus;
  bot: TaskBot;
  model: string;
  summary: string;
  dependsOn?: string;
  scheduleNote?: string;
  milestones: string[];
  updatedAt: string;
};

const BOTS: Record<string, TaskBot> = {
  ace: { id: "ace", name: "Ace", shape: "squircle", from: "#7C3AED", to: "#C084FC" },
  palinurus: { id: "palinurus", name: "Palinurus", shape: "hex", from: "#0284C7", to: "#38BDF8" },
  achates: { id: "achates", name: "Achates", shape: "orb", from: "#059669", to: "#34D399" },
  sales: { id: "sales", name: "Sales Desk", shape: "diamond", from: "#E11D48", to: "#FB7185" },
  backups: { id: "backups", name: "Backup Checker", shape: "pebble", from: "#4F46E5", to: "#818CF8" },
};

const INITIAL_TASKS: DemoTask[] = [
  {
    id: "t-deploy",
    title: "Deploy v3.5 to staging",
    status: "queued",
    bot: BOTS.palinurus,
    model: "Grok",
    summary: "Starts automatically once checkout tests pass.",
    dependsOn: "Fix checkout timeout",
    milestones: ["Queued by create_plan", "Waiting on Fix checkout timeout"],
    updatedAt: "Queued",
  },
  {
    id: "t-digest",
    title: "Send weekly ops summary",
    status: "queued",
    bot: BOTS.achates,
    model: "Gemini Neon",
    summary: "Collects error counts, open PRs and uptime for Telegram.",
    scheduleNote: "Starts in 20m",
    milestones: ["Scheduled one-shot run", "Delivers to Telegram"],
    updatedAt: "In 20m",
  },
  {
    id: "t-checkout",
    title: "Fix checkout timeout",
    status: "running",
    bot: BOTS.ace,
    model: "Claude Opus",
    summary: "Patched session lock release; running 24 integration tests.",
    milestones: [
      "Reproduced timeout on staging trace",
      "Updated checkout.ts error cleanup path",
      "Running integration test suite (19/24 passed)",
    ],
    updatedAt: "Running · 1m 42s",
  },
  {
    id: "t-ssl",
    title: "Audit TLS certs across 4 hosts",
    status: "running",
    bot: BOTS.palinurus,
    model: "Grok",
    summary: "Checking expiry windows on web-1, web-2, api-1 and db-1.",
    milestones: [
      "Connected to web-1 and web-2 (62 days left)",
      "Inspecting api-1 and db-1 certificates",
    ],
    updatedAt: "Running · 28s",
  },
  {
    id: "t-stripe",
    title: "Rotate production Stripe webhook key",
    status: "blocked",
    bot: BOTS.palinurus,
    model: "Grok",
    summary: "Needs your OK before updating the encrypted secret on prod-1.",
    milestones: [
      "Created replacement webhook endpoint in Stripe",
      "Verified signature check on staging",
      "Waiting for your approval to swap prod-1 secret",
    ],
    updatedAt: "Needs you",
  },
  {
    id: "t-lead",
    title: "Draft Brightside Health proposal",
    status: "done",
    bot: BOTS.sales,
    model: "Claude Opus",
    summary: "Saved 180-seat quote draft in Gmail and logged deal in HubSpot.",
    milestones: [
      "Pulled seat tiers and SLA terms",
      "Saved draft reply to Dana Kim in Gmail",
      "Updated HubSpot deal stage",
    ],
    updatedAt: "Done · 11m ago",
  },
  {
    id: "t-backup",
    title: "Test nightly database restore",
    status: "done",
    bot: BOTS.backups,
    model: "Grok",
    summary: "Restored 14 GB snapshot in 41s; row counts and checksums match.",
    milestones: [
      "Downloaded latest snapshot from object storage",
      "Restored into fresh test instance in 41s",
      "Checksum and row counts verified",
    ],
    updatedAt: "Done · 2h ago",
  },
];

const RECURRING_PREVIEW = [
  { name: "Morning briefing", schedule: "Every day at 08:00", bot: BOTS.achates, status: "Last run ok · 4h ago" },
  { name: "Nightly backup restore check", schedule: "Every day at 02:30", bot: BOTS.backups, status: "Last run ok · 10h ago" },
  { name: "GitHub failed CI triage", schedule: "Every 30 minutes", bot: BOTS.ace, status: "Active · next in 12m" },
  { name: "Disk & certificate watch", schedule: "Every 6 hours", bot: BOTS.palinurus, status: "Active · next in 3h" },
];

const COLUMNS: { id: TaskStatus; label: string; dot: string }[] = [
  { id: "queued", label: "Queued", dot: "bg-sky-500" },
  { id: "running", label: "Running", dot: "bg-blue-500 animate-pulse" },
  { id: "blocked", label: "Needs you", dot: "bg-amber-500 animate-pulse" },
  { id: "done", label: "Done", dot: "bg-emerald-500" },
];

type ViewMode = "board" | "list" | "recurring";

export function TasksBoard() {
  const [tasks, setTasks] = useState<DemoTask[]>(INITIAL_TASKS);
  const [view, setView] = useState<ViewMode>("board");
  const [selectedId, setSelectedId] = useState<string>("t-stripe");
  const [botFilter, setBotFilter] = useState<string>("all");

  const visibleTasks = botFilter === "all" ? tasks : tasks.filter((t) => t.bot.id === botFilter);
  const selected = tasks.find((t) => t.id === selectedId) ?? tasks[0];
  const blockedCount = tasks.filter((t) => t.status === "blocked").length;

  const approveBlocked = (id: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              status: "done",
              summary: "Approved. Updated encrypted webhook secret on prod-1 and verified live events.",
              updatedAt: "Done · just now",
              milestones: [
                ...task.milestones.slice(0, 2),
                "Approved by you",
                "Swapped secret on prod-1 and verified 200 OK webhook",
              ],
            }
          : task,
      ),
    );
  };

  const runQueuedNow = (id: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              status: "running",
              dependsOn: undefined,
              scheduleNote: undefined,
              summary: "Running now in an isolated background worker.",
              updatedAt: "Running · just started",
              milestones: [...task.milestones, "Started immediately from Tasks board"],
            }
          : task,
      ),
    );
  };

  const resetDemo = () => {
    setTasks(INITIAL_TASKS);
    setSelectedId("t-stripe");
    setBotFilter("all");
  };

  const isModified = tasks !== INITIAL_TASKS;

  return (
    <Section id="tasks" label="Tasks board">
      {/* Editorial opener matching Roles & Routines */}
      <div className="flex flex-col justify-between gap-6 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:px-12">
        <div className="max-w-[960px]">
          <h2 className="font-display text-[32px] leading-[1.06] font-medium tracking-[-0.03em] sm:text-[42px]">
            <span className="block text-fg">One board for every job.</span>
            <span className="block text-muted">Queue background work, chain steps together, and step in only when needed.</span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href="/desktop" variant="outline" size="md" arrow>
            Explore Desktop
          </ButtonLink>
        </div>
      </div>

      {/* Interactive Tasks Board frame */}
      <div className="px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
          {/* Top toolbar matching JobsPanel.jsx */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/80 px-4 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 text-[15px] font-medium text-fg">
                <Icon icon={KanbanIcon} size={17} strokeWidth={1.8} className="text-accent" />
                <span>Tasks</span>
              </span>

              {blockedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setView("board");
                    setSelectedId("t-stripe");
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-medium text-amber-600 transition-colors hover:bg-amber-500/25 dark:text-amber-300"
                >
                  <Icon icon={Alert02Icon} size={12} strokeWidth={2} />
                  <span>{blockedCount} needs you</span>
                </button>
              )}

              {isModified && (
                <button
                  type="button"
                  onClick={resetDemo}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted transition-colors hover:text-fg"
                >
                  <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                  <span>Reset demo</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Scope selector */}
              <div className="hidden items-center gap-1 sm:flex">
                <button
                  type="button"
                  onClick={() => setBotFilter("all")}
                  aria-pressed={botFilter === "all"}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    botFilter === "all"
                      ? "border-fg/20 bg-panel-2 text-fg"
                      : "border-line bg-bg text-muted hover:text-fg"
                  }`}
                >
                  All bots
                </button>
                {[BOTS.ace, BOTS.palinurus].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBotFilter(botFilter === b.id ? "all" : b.id)}
                    aria-pressed={botFilter === b.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      botFilter === b.id
                        ? "border-fg/20 bg-panel-2 text-fg"
                        : "border-line bg-bg text-muted hover:text-fg"
                    }`}
                  >
                    <StillFace shape={b.shape} from={b.from} to={b.to} size={13} />
                    <span>{b.name}</span>
                  </button>
                ))}
              </div>

              {/* Board / List / Recurring segmented switch */}
              <div
                role="tablist"
                aria-label="Tasks view"
                className="inline-flex items-center rounded-full border border-line bg-panel p-0.5 text-[12.5px]"
              >
                {(
                  [
                    { id: "board", label: "Board" },
                    { id: "list", label: `List (${visibleTasks.length})` },
                    { id: "recurring", label: `Recurring (${RECURRING_PREVIEW.length})` },
                  ] as const
                ).map((tab) => {
                  const active = view === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setView(tab.id)}
                      className={`rounded-full px-3 py-1 font-medium transition-colors ${
                        active ? "bg-fg text-bg" : "text-muted hover:text-fg"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Main View Body */}
          <div className="p-4 sm:p-6">
            {view === "board" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {COLUMNS.map((col) => {
                  const colTasks = visibleTasks.filter((t) => t.status === col.id);
                  return (
                    <div
                      key={col.id}
                      className="flex flex-col rounded-2xl border border-line bg-bg/85 overflow-hidden"
                    >
                      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
                        <span aria-hidden="true" className={`size-2 rounded-full ${col.dot}`} />
                        <span className="text-[13px] font-medium text-fg">{col.label}</span>
                        <span className="ml-auto font-mono text-[11.5px] text-subtle tabular-nums">
                          {colTasks.length}
                        </span>
                      </div>

                      <div className="flex-1 space-y-2.5 p-2.5">
                        {colTasks.length === 0 ? (
                          <p className="py-8 text-center text-[12.5px] text-subtle">Nothing waiting here</p>
                        ) : (
                          colTasks.map((task) => {
                            const isSelected = selected?.id === task.id;
                            return (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => setSelectedId(task.id)}
                                className={`block w-full rounded-xl border p-3 text-left transition-all ${
                                  isSelected
                                    ? "border-accent/55 bg-panel shadow-[0_0_0_1px_rgb(124_58_237/0.2)]"
                                    : task.status === "blocked"
                                      ? "border-amber-500/35 bg-amber-500/[0.04] hover:border-amber-500/55"
                                      : "border-line bg-panel/50 hover:border-fg/20 hover:bg-panel"
                                }`}
                              >
                                <p className="text-[13.5px] leading-snug font-medium text-fg">{task.title}</p>
                                <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-muted">
                                  {task.summary}
                                </p>

                                {(task.dependsOn || task.scheduleNote) && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {task.dependsOn && (
                                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-[11px] text-muted">
                                        <Icon icon={Link01Icon} size={11} strokeWidth={2} />
                                        <span>After: {task.dependsOn}</span>
                                      </span>
                                    )}
                                    {task.scheduleNote && (
                                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-[11px] text-muted">
                                        <Icon icon={Clock01Icon} size={11} strokeWidth={2} />
                                        <span>{task.scheduleNote}</span>
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] text-muted">
                                    <StillFace
                                      shape={task.bot.shape}
                                      from={task.bot.from}
                                      to={task.bot.to}
                                      size={15}
                                    />
                                    <span className="truncate">{task.bot.name}</span>
                                  </span>
                                  <span className="shrink-0 rounded-md bg-panel-2 px-1.5 py-0.5 text-[11px] text-muted">
                                    {task.model}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {view === "list" && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg">
                {visibleTasks.map((task) => {
                  const col = COLUMNS.find((c) => c.id === task.status) ?? COLUMNS[0];
                  const isSelected = selected?.id === task.id;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setSelectedId(task.id)}
                      className={`flex w-full flex-wrap items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        isSelected ? "bg-panel" : "hover:bg-panel/50"
                      }`}
                    >
                      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${col.dot}`} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-fg">{task.title}</p>
                        <p className="truncate text-[12.5px] text-muted">{task.summary}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                        <StillFace shape={task.bot.shape} from={task.bot.from} to={task.bot.to} size={16} />
                        <span>{task.bot.name}</span>
                      </span>
                      <span className="rounded-md bg-panel-2 px-2 py-0.5 text-[11.5px] text-muted">{task.model}</span>
                      <span className="font-mono text-[11.5px] text-subtle tabular-nums">{task.updatedAt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {view === "recurring" && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg">
                {RECURRING_PREVIEW.map((job) => (
                  <div key={job.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-8 place-items-center rounded-xl border border-line bg-panel text-muted">
                        <Icon icon={Calendar03Icon} size={15} strokeWidth={1.8} />
                      </span>
                      <div>
                        <p className="text-[14px] font-medium text-fg">{job.name}</p>
                        <p className="text-[12.5px] text-muted">{job.schedule}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                        <StillFace shape={job.bot.shape} from={job.bot.from} to={job.bot.to} size={16} />
                        <span>{job.bot.name}</span>
                      </span>
                      <span className="text-[12.5px] text-subtle">{job.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Selected task drawer / inspector strip */}
            {view !== "recurring" && selected && (
              <div className="mt-4 flex flex-col justify-between gap-5 rounded-2xl border border-line bg-bg p-4 sm:p-5 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StillFace shape={selected.bot.shape} from={selected.bot.from} to={selected.bot.to} size={22} />
                    <h3 className="text-[15px] font-medium text-fg">{selected.title}</h3>
                    <span className="rounded-full border border-line bg-panel px-2.5 py-0.5 text-[12px] text-muted">
                      {selected.bot.name} · {selected.model}
                    </span>
                    <span className="font-mono text-[11.5px] text-subtle">{selected.updatedAt}</span>
                  </div>

                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
                    {selected.milestones.map((step, i) => (
                      <li key={i} className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                        <Icon
                          icon={CheckmarkCircle02Icon}
                          size={13}
                          strokeWidth={2}
                          className={
                            selected.status === "blocked" && i === selected.milestones.length - 1
                              ? "text-amber-500"
                              : "text-emerald-500"
                          }
                        />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {selected.status === "blocked" && (
                    <button
                      type="button"
                      onClick={() => approveBlocked(selected.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-strong px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[color-mix(in_oklab,var(--accent-strong)_88%,white)]"
                    >
                      <Icon icon={PlayIcon} size={13} strokeWidth={2.2} />
                      <span>Approve & finish</span>
                    </button>
                  )}
                  {selected.status === "queued" && (
                    <button
                      type="button"
                      onClick={() => runQueuedNow(selected.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-fg px-4 text-[13.5px] font-medium text-bg transition-colors hover:bg-fg/85"
                    >
                      <Icon icon={PlayIcon} size={13} strokeWidth={2.2} />
                      <span>Run now</span>
                    </button>
                  )}
                  {selected.status === "running" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3.5 py-1.5 text-[13px] text-muted">
                      <span className="size-2 animate-pulse rounded-full bg-blue-500" />
                      <span>Working in background</span>
                    </span>
                  )}
                  {selected.status === "done" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-[13px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Icon icon={CheckmarkCircle02Icon} size={14} strokeWidth={2} />
                      <span>Completed</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}
