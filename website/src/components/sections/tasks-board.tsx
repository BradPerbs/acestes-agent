"use client";

import { useState } from "react";
import {
  Alert02Icon,
  BrainIcon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CreditCardIcon,
  File01Icon,
  KanbanIcon,
  Layers01Icon,
  Link01Icon,
  MoreHorizontalIcon,
  PlayIcon,
  PlugSocketIcon,
  RefreshIcon,
  Settings01Icon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { Section } from "../frame";
import { Icon } from "../icon";
import { StillFace } from "../still-face";
import { ButtonLink } from "../ui";

const RAISED = "#0a0a0a";
const GROUND = "linear-gradient(to bottom, rgb(255 255 255 / 0.025), rgb(255 255 255 / 0) 420px)";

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
  summary: string;
  chip?: { kind: "dep" | "time"; label: string };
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
    summary: "Starts automatically once checkout tests pass.",
    chip: { kind: "dep", label: "After: Fix checkout timeout" },
    milestones: ["Queued by plan", "Waiting on Fix checkout timeout"],
    updatedAt: "Queued",
  },
  {
    id: "t-digest",
    title: "Send weekly ops summary",
    status: "queued",
    bot: BOTS.achates,
    summary: "Collects error counts, open PRs and uptime for Telegram.",
    chip: { kind: "time", label: "In 20m" },
    milestones: ["Scheduled one-shot run", "Delivers to Telegram"],
    updatedAt: "In 20m",
  },
  {
    id: "t-checkout",
    title: "Fix checkout timeout",
    status: "running",
    bot: BOTS.ace,
    summary: "Patched session lock release; running 24 integration tests.",
    milestones: [
      "Reproduced timeout on staging trace",
      "Updated checkout.ts lock cleanup",
      "Running integration tests (19/24 passed)",
    ],
    updatedAt: "1m 42s",
  },
  {
    id: "t-ssl",
    title: "Audit TLS certs across 4 hosts",
    status: "running",
    bot: BOTS.palinurus,
    summary: "Checking expiry windows on web-1, web-2, api-1 and db-1.",
    milestones: ["web-1 & web-2 OK (62 days left)", "Inspecting api-1 and db-1"],
    updatedAt: "28s",
  },
  {
    id: "t-stripe",
    title: "Rotate production Stripe key",
    status: "blocked",
    bot: BOTS.palinurus,
    summary: "Waiting for your OK before updating prod-1.",
    milestones: [
      "Created replacement webhook in Stripe",
      "Verified signature check on staging",
      "Waiting for approval to swap prod-1 secret",
    ],
    updatedAt: "Needs you",
  },
  {
    id: "t-lead",
    title: "Draft Brightside proposal",
    status: "done",
    bot: BOTS.sales,
    summary: "Saved 180-seat quote in Gmail and logged deal in HubSpot.",
    milestones: ["Pulled seat tiers", "Saved Gmail draft to Dana Kim", "Updated HubSpot deal"],
    updatedAt: "11m ago",
  },
  {
    id: "t-backup",
    title: "Test nightly DB restore",
    status: "done",
    bot: BOTS.backups,
    summary: "Restored 14 GB snapshot in 41s; checksums match.",
    milestones: ["Fetched latest snapshot", "Restored in 41s", "Checksum verified"],
    updatedAt: "2h ago",
  },
];

const RECURRING_PREVIEW = [
  { name: "Morning briefing", schedule: "Every day at 08:00", bot: BOTS.achates, status: "Last run ok · 4h ago" },
  { name: "Nightly backup restore check", schedule: "Every day at 02:30", bot: BOTS.backups, status: "Last run ok · 10h ago" },
  { name: "GitHub failed CI triage", schedule: "Every 30 minutes", bot: BOTS.ace, status: "Next in 12m" },
  { name: "Disk & certificate watch", schedule: "Every 6 hours", bot: BOTS.palinurus, status: "Next in 3h" },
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
              summary: "Approved. Swapped encrypted secret on prod-1 and verified 200 OK.",
              updatedAt: "Just now",
              milestones: [
                ...task.milestones.slice(0, 2),
                "Approved by you",
                "Swapped secret on prod-1 and verified webhook",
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
              chip: undefined,
              summary: "Running now in a background worker.",
              updatedAt: "Just started",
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

      {/* Real Acestes Cloud shell (44px icon rail with Kanban active + unified #0a0a0a panel) */}
      <div className="px-3 py-8 sm:px-8 sm:py-12 lg:px-12">
        <div
          className="mx-auto flex max-w-[1140px] flex-col overflow-hidden rounded-[20px] bg-black p-3 text-white ring-1 ring-black/10 dark:ring-white/[0.1]"
          style={{ backgroundColor: "#000", backgroundImage: GROUND }}
        >
          <div className="flex min-h-[540px] gap-3">
            {/* Left 44px icon rail matching CloudSidebar (KanbanIcon active) */}
            <div className="hidden w-[44px] shrink-0 flex-col items-center border-r border-white/[0.08] pr-1.5 lg:flex">
              <div className="flex flex-col items-center gap-1">
                <span className="grid size-8 place-items-center rounded-xl text-neutral-500">
                  <Icon icon={Layers01Icon} size={17} strokeWidth={1.65} />
                </span>
                <span
                  aria-label="Tasks"
                  className="grid size-8 place-items-center rounded-xl bg-[#141414] text-white"
                >
                  <Icon icon={KanbanIcon} size={17} strokeWidth={1.75} />
                </span>
                <span className="grid size-8 place-items-center rounded-xl text-neutral-500">
                  <Icon icon={PlugSocketIcon} size={17} strokeWidth={1.65} />
                </span>
                <span className="grid size-8 place-items-center rounded-xl text-neutral-500">
                  <Icon icon={MoreHorizontalIcon} size={17} strokeWidth={1.65} />
                </span>
              </div>
              <div className="my-2 w-5 border-t border-white/[0.08]" />
              <div className="flex flex-col items-center gap-1">
                {[BrainIcon, File01Icon, SlidersHorizontalIcon].map((ic, i) => (
                  <span key={i} className="grid size-8 place-items-center rounded-xl text-neutral-500">
                    <Icon icon={ic} size={17} strokeWidth={1.65} />
                  </span>
                ))}
              </div>
              <div className="min-h-2 flex-1" />
              <div className="flex flex-col items-center gap-1 pb-0.5">
                <span className="grid size-8 place-items-center rounded-lg text-neutral-500">
                  <Icon icon={CreditCardIcon} size={16} strokeWidth={1.75} />
                </span>
                <span className="grid size-8 place-items-center rounded-lg text-neutral-500">
                  <Icon icon={Settings01Icon} size={16} strokeWidth={1.75} />
                </span>
              </div>
            </div>

            {/* Unified #0a0a0a Tasks Panel (matching JobsPanel.jsx) */}
            <div
              className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[16px]"
              style={{ background: RAISED }}
            >
              {/* Minimal header bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold tracking-[-0.015em] text-white">Tasks</span>

                  {blockedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setView("board");
                        setSelectedId("t-stripe");
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 transition-colors hover:bg-amber-500/25"
                    >
                      <Icon icon={Alert02Icon} size={11} strokeWidth={2} />
                      <span>{blockedCount} needs you</span>
                    </button>
                  )}

                  {isModified && (
                    <button
                      type="button"
                      onClick={resetDemo}
                      className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-neutral-300 transition-colors hover:bg-white/[0.1] hover:text-white"
                    >
                      <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Subtle bot scope toggle */}
                  <div className="hidden items-center gap-1 sm:flex">
                    <button
                      type="button"
                      onClick={() => setBotFilter("all")}
                      aria-pressed={botFilter === "all"}
                      className={`rounded-lg px-2 py-1 text-[11.5px] font-medium transition-colors ${
                        botFilter === "all"
                          ? "bg-white/[0.1] text-white"
                          : "text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200"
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
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-medium transition-colors ${
                          botFilter === b.id
                            ? "bg-white/[0.1] text-white"
                            : "text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200"
                        }`}
                      >
                        <StillFace shape={b.shape} from={b.from} to={b.to} size={13} />
                        <span>{b.name}</span>
                      </button>
                    ))}
                  </div>

                  {/* Real SegmentedControl style */}
                  <div
                    role="tablist"
                    aria-label="Tasks view"
                    className="inline-flex items-center rounded-lg bg-white/[0.05] p-0.5 text-[12px]"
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
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                            active ? "bg-[#1e1e22] text-white shadow-sm" : "text-neutral-400 hover:text-neutral-200"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* View Body */}
              <div className="flex-1 p-4 sm:p-5">
                {view === "board" && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                    {COLUMNS.map((col) => {
                      const colTasks = visibleTasks.filter((t) => t.status === col.id);
                      return (
                        <div
                          key={col.id}
                          className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.05] bg-white/[0.02]"
                        >
                          <div className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-2.5">
                            <span aria-hidden="true" className={`size-1.5 rounded-full ${col.dot}`} />
                            <span className="text-[12px] font-medium text-neutral-300">{col.label}</span>
                            <span className="ml-auto font-mono text-[11px] text-neutral-500 tabular-nums">
                              {colTasks.length}
                            </span>
                          </div>

                          <div className="flex-1 space-y-2 p-2">
                            {colTasks.length === 0 ? (
                              <p className="py-8 text-center text-[12px] text-neutral-600">Nothing here</p>
                            ) : (
                              colTasks.map((task) => {
                                const isSelected = selected?.id === task.id;
                                return (
                                  <button
                                    key={task.id}
                                    type="button"
                                    onClick={() => setSelectedId(task.id)}
                                    className={`block w-full rounded-xl border p-3 text-left transition-colors ${
                                      isSelected
                                        ? "border-white/[0.22] bg-[#141417]"
                                        : task.status === "blocked"
                                          ? "border-amber-500/25 bg-amber-500/[0.04] hover:border-amber-500/45"
                                          : "border-white/[0.06] bg-[#0f0f11] hover:border-white/[0.13]"
                                    }`}
                                  >
                                    <p className="text-[13px] leading-snug font-medium text-gray-100">{task.title}</p>
                                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-neutral-400">
                                      {task.summary}
                                    </p>

                                    {task.chip && (
                                      <div className="mt-2">
                                        <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[11px] text-neutral-400">
                                          <Icon
                                            icon={task.chip.kind === "dep" ? Link01Icon : Clock01Icon}
                                            size={10}
                                            strokeWidth={2}
                                          />
                                          <span>{task.chip.label}</span>
                                        </span>
                                      </div>
                                    )}

                                    <div className="mt-2.5 flex items-center justify-between gap-2">
                                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[11.5px] text-neutral-400">
                                        <StillFace
                                          shape={task.bot.shape}
                                          from={task.bot.from}
                                          to={task.bot.to}
                                          size={14}
                                        />
                                        <span className="truncate">{task.bot.name}</span>
                                      </span>
                                      <span className="shrink-0 text-[11px] text-neutral-500 tabular-nums">
                                        {task.updatedAt}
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
                  <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02]">
                    {visibleTasks.map((task) => {
                      const col = COLUMNS.find((c) => c.id === task.status) ?? COLUMNS[0];
                      const isSelected = selected?.id === task.id;
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => setSelectedId(task.id)}
                          className={`flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors ${
                            isSelected ? "bg-white/[0.05]" : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${col.dot}`} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-gray-100">{task.title}</p>
                            <p className="truncate text-[12px] text-neutral-400">{task.summary}</p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-neutral-400">
                            <StillFace shape={task.bot.shape} from={task.bot.from} to={task.bot.to} size={15} />
                            <span>{task.bot.name}</span>
                          </span>
                          <span className="text-[11.5px] text-neutral-500 tabular-nums">{task.updatedAt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {view === "recurring" && (
                  <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02]">
                    {RECURRING_PREVIEW.map((job) => (
                      <div key={job.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid size-7 place-items-center rounded-lg bg-white/[0.05] text-neutral-400">
                            <Icon icon={Calendar03Icon} size={14} strokeWidth={1.8} />
                          </span>
                          <div>
                            <p className="text-[13px] font-medium text-gray-100">{job.name}</p>
                            <p className="text-[12px] text-neutral-400">{job.schedule}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-neutral-400">
                            <StillFace shape={job.bot.shape} from={job.bot.from} to={job.bot.to} size={15} />
                            <span>{job.bot.name}</span>
                          </span>
                          <span className="text-[11.5px] text-neutral-500">{job.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Minimal inline TaskDrawer footer inside the same #0a0a0a surface */}
              {view !== "recurring" && selected && (
                <div className="flex flex-col justify-between gap-4 border-t border-white/[0.06] bg-white/[0.015] px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StillFace shape={selected.bot.shape} from={selected.bot.from} to={selected.bot.to} size={18} />
                      <span className="text-[13px] font-medium text-white">{selected.title}</span>
                      <span className="text-[12px] text-neutral-500">· {selected.bot.name}</span>
                    </div>
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                      {selected.milestones.map((step, i) => (
                        <li key={i} className="inline-flex items-center gap-1.5 text-[12px] text-neutral-400">
                          <Icon
                            icon={CheckmarkCircle02Icon}
                            size={12}
                            strokeWidth={2}
                            className={
                              selected.status === "blocked" && i === selected.milestones.length - 1
                                ? "text-amber-400"
                                : "text-emerald-400"
                            }
                          />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex shrink-0 items-center">
                    {selected.status === "blocked" && (
                      <button
                        type="button"
                        onClick={() => approveBlocked(selected.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-medium text-black transition-colors hover:bg-white/90"
                      >
                        <Icon icon={PlayIcon} size={12} strokeWidth={2.2} />
                        <span>Approve & finish</span>
                      </button>
                    )}
                    {selected.status === "queued" && (
                      <button
                        type="button"
                        onClick={() => runQueuedNow(selected.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.1] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-white/[0.16]"
                      >
                        <Icon icon={PlayIcon} size={12} strokeWidth={2.2} />
                        <span>Run now</span>
                      </button>
                    )}
                    {selected.status === "running" && (
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-neutral-400">
                        <span className="size-1.5 animate-pulse rounded-full bg-blue-500" />
                        <span>Running in background</span>
                      </span>
                    )}
                    {selected.status === "done" && (
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-emerald-400">
                        <Icon icon={CheckmarkCircle02Icon} size={13} strokeWidth={2} />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
