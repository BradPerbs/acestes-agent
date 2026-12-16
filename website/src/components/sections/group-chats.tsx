"use client";

import { useState } from "react";
import { ArrowTurnBackwardIcon, CheckmarkCircle02Icon, SentIcon, UserGroupIcon } from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { Section } from "../frame";
import { Icon } from "../icon";
import { StillFace } from "../still-face";
import { ButtonLink } from "../ui";

type BotMember = {
  id: string;
  name: string;
  role: string;
  model: string;
  shape: ShapeId;
  from: string;
  to: string;
};

type ChatMessage = {
  id: string;
  sender: "user" | string;
  time: string;
  replyTo?: { author: string; excerpt: string };
  mentions?: string[];
  text: string;
  handoff?: string;
  meta?: string;
};

type GroupRoom = {
  id: string;
  name: string;
  subtitle: string;
  members: BotMember[];
  silentNote?: string;
  draftPlaceholder: string;
  messages: ChatMessage[];
};

const BOTS: Record<string, BotMember> = {
  ace: {
    id: "ace",
    name: "Ace",
    role: "Coding",
    model: "Claude Opus",
    shape: "squircle",
    from: "#7C3AED",
    to: "#C084FC",
  },
  palinurus: {
    id: "palinurus",
    name: "Palinurus",
    role: "Servers",
    model: "Grok",
    shape: "hex",
    from: "#0284C7",
    to: "#38BDF8",
  },
  achates: {
    id: "achates",
    name: "Achates",
    role: "QA & Browser",
    model: "Gemini Neon",
    shape: "orb",
    from: "#059669",
    to: "#34D399",
  },
  backups: {
    id: "backups",
    name: "Backup Checker",
    role: "Backups",
    model: "Grok",
    shape: "pebble",
    from: "#4F46E5",
    to: "#818CF8",
  },
  chief: {
    id: "chief",
    name: "Chief of Staff",
    role: "Calendar & Inbox",
    model: "Gemini Neon",
    shape: "halo",
    from: "#D97706",
    to: "#FBBF24",
  },
  sales: {
    id: "sales",
    name: "Sales Desk",
    role: "CRM & Leads",
    model: "Claude Opus",
    shape: "diamond",
    from: "#E11D48",
    to: "#FB7185",
  },
};

const ROOMS: GroupRoom[] = [
  {
    id: "release",
    name: "Release squad",
    subtitle: "3 bots · @mentions & handoffs",
    members: [BOTS.palinurus, BOTS.ace, BOTS.achates],
    draftPlaceholder: "Message Release squad... type @ to call a bot or @everyone",
    messages: [
      {
        id: "r1",
        sender: "user",
        time: "10:14",
        mentions: ["@Palinurus"],
        text: "Checkout started timing out on staging after deploy #218. Find the cause and get a fix verified.",
      },
      {
        id: "r2",
        sender: "palinurus",
        time: "10:14",
        text: "Checked nginx and app logs on staging-2. Requests stall waiting on the session lock in checkout.ts:142.",
        handoff: "@Ace",
        meta: "SSH · staging-2",
      },
      {
        id: "r3",
        sender: "ace",
        time: "10:15",
        replyTo: { author: "Palinurus", excerpt: "Requests stall waiting on the session lock in checkout.ts:142." },
        text: "Fixed the lock release in the error path, ran all 24 checkout tests (all green), and pushed branch fix/checkout-lock.",
        handoff: "@Achates",
        meta: "3 files · 24 tests passed",
      },
      {
        id: "r4",
        sender: "achates",
        time: "10:16",
        text: "Ran a full cart-to-receipt checkout in a real browser on staging. Completed in 1.4s with zero console errors.",
        meta: "Browser check passed",
      },
    ],
  },
  {
    id: "ops",
    name: "Ops war room",
    subtitle: "3 bots · Silent routing",
    members: [BOTS.palinurus, BOTS.achates, BOTS.backups],
    silentNote: "Backup Checker stayed quiet (nothing to add)",
    draftPlaceholder: "Ask the room anything... only the bots that can help will jump in",
    messages: [
      {
        id: "o1",
        sender: "user",
        time: "09:12",
        text: "Why did API latency jump at 09:10?",
      },
      {
        id: "o2",
        sender: "palinurus",
        time: "09:12",
        text: "Postgres autovacuum kicked in on db-01 at 09:09 while a large export query held a read lock. Lock cleared at 09:11 and CPU is back to 18%.",
        handoff: "@Achates",
        meta: "Checked db-01 metrics",
      },
      {
        id: "o3",
        sender: "achates",
        time: "09:13",
        text: "Confirmed live endpoints on tryacestes.com are back under 140ms p95 across 10 checks.",
        meta: "Live probe · 136ms",
      },
    ],
  },
  {
    id: "morning",
    name: "Morning desk",
    subtitle: "3 bots · Reply to wake one bot",
    members: [BOTS.chief, BOTS.sales, BOTS.ace],
    draftPlaceholder: "Reply to any message to address that bot directly",
    messages: [
      {
        id: "m1",
        sender: "user",
        time: "08:02",
        mentions: ["@everyone"],
        text: "What actually needs me before noon?",
      },
      {
        id: "m2",
        sender: "chief",
        time: "08:02",
        text: "Two calls on your calendar: Design review at 10:30 and Brightside Health at 14:00. Pre-call notes are in Notion.",
        meta: "Calendar & Notion",
      },
      {
        id: "m3",
        sender: "sales",
        time: "08:02",
        text: "Dana Kim at Brightside asked for 180-seat pricing. Drafted a reply in Gmail and logged the deal in HubSpot.",
        meta: "Gmail & HubSpot",
      },
      {
        id: "m4",
        sender: "user",
        time: "08:03",
        replyTo: { author: "Sales Desk", excerpt: "Dana Kim at Brightside asked for 180-seat pricing..." },
        text: "Go ahead and send that draft, and CC Mark.",
      },
      {
        id: "m5",
        sender: "sales",
        time: "08:03",
        text: "Sent to Dana with Mark on CC and updated the HubSpot stage to Proposal sent.",
        meta: "Only Sales Desk woke up",
      },
    ],
  },
];

function GroupAvatarStack({ members, size = 32 }: { members: BotMember[]; size?: number }) {
  const shown = members.slice(0, 4);
  const cell = Math.max(12, Math.round(size * 0.48));
  return (
    <span
      style={{ width: size, height: size }}
      className="relative inline-grid shrink-0 grid-cols-2 place-items-center"
      aria-hidden="true"
    >
      {shown.map((m, idx) => (
        <span key={m.id} className={shown.length === 3 && idx === 2 ? "col-span-2 -mt-1" : ""}>
          <StillFace shape={m.shape} from={m.from} to={m.to} size={cell} />
        </span>
      ))}
    </span>
  );
}

export function GroupChats() {
  const [roomId, setRoomId] = useState<string>(ROOMS[0].id);
  const [focusedBotId, setFocusedBotId] = useState<string | null>(null);

  const room = ROOMS.find((r) => r.id === roomId) ?? ROOMS[0];
  const memberById = new Map(room.members.map((m) => [m.id, m]));

  const selectRoom = (id: string) => {
    setRoomId(id);
    setFocusedBotId(null);
  };

  return (
    <Section id="groups" label="Multi-bot group chats">
      {/* Editorial opener matching Roles & Routines */}
      <div className="flex flex-col justify-between gap-6 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:px-12">
        <div className="max-w-[960px]">
          <h2 className="font-display text-[32px] leading-[1.06] font-medium tracking-[-0.03em] sm:text-[42px]">
            <span className="block text-fg">Put your bots in one room.</span>
            <span className="block text-muted">Tag one with @, reply to any message, or let them hand work off.</span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href="/#download" variant="outline" size="md" arrow>
            Try group chats
          </ButtonLink>
        </div>
      </div>

      {/* Interactive split: room switcher & feature facts on left, live group thread on right */}
      <div className="grid lg:grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)] lg:divide-x lg:divide-line">
        {/* Left: Group rooms + how routing works */}
        <div className="flex flex-col justify-between border-b border-line px-5 py-7 sm:px-10 sm:py-9 lg:border-b-0 lg:px-12">
          <div>
            <p className="text-[13px] font-medium text-muted">Shared rooms (up to 12 bots)</p>
            <div className="mt-3.5 space-y-2" role="tablist" aria-label="Example group chats">
              {ROOMS.map((item) => {
                const active = item.id === room.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectRoom(item.id)}
                    className={`group flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all ${
                      active
                        ? "border-fg/20 bg-panel shadow-[0_1px_0_rgb(255_255_255/0.04)]"
                        : "border-transparent bg-transparent hover:border-line hover:bg-panel/50"
                    }`}
                  >
                    <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-bg">
                      <GroupAvatarStack members={item.members} size={30} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[15px] font-medium ${active ? "text-fg" : "text-fg/80 group-hover:text-fg"}`}>
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-muted">{item.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-4 border-t border-line pt-7 sm:grid-cols-3 lg:grid-cols-1">
            <div>
              <dt className="text-[14px] font-medium text-fg">Silent routing</dt>
              <dd className="mt-0.5 text-[13.5px] leading-relaxed text-muted">
                Unaddressed bots stay quiet unless they actually have something useful to contribute.
              </dd>
            </div>
            <div>
              <dt className="text-[14px] font-medium text-fg">Bot-to-bot handoffs</dt>
              <dd className="mt-0.5 text-[13.5px] leading-relaxed text-muted">
                One bot can tag another with @ to finish the next step in the same thread.
              </dd>
            </div>
            <div>
              <dt className="text-[14px] font-medium text-fg">Reply to any message</dt>
              <dd className="mt-0.5 text-[13.5px] leading-relaxed text-muted">
                Quote a specific reply to wake only that bot without repeating context.
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Live group chat transcript */}
        <div className="flex flex-col bg-panel/25">
          {/* Room header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/60 px-5 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-panel">
                <GroupAvatarStack members={room.members} size={26} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-medium text-fg">{room.name}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-2 py-0.5 text-[11.5px] text-muted">
                    <Icon icon={UserGroupIcon} size={11} strokeWidth={2} />
                    <span>{room.members.length} bots</span>
                  </span>
                </div>
                <p className="text-[12.5px] text-subtle">Click a bot chip to highlight its messages</p>
              </div>
            </div>

            {/* Interactive member pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {room.members.map((m) => {
                const selected = focusedBotId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFocusedBotId(selected ? null : m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? "border-accent/50 bg-accent/15 text-fg"
                        : "border-line bg-bg text-muted hover:border-fg/25 hover:text-fg"
                    }`}
                  >
                    <StillFace shape={m.shape} from={m.from} to={m.to} size={14} />
                    <span>@{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Messages */}
          <div key={room.id} className="flex-1 space-y-4 px-5 py-6 sm:px-8">
            {room.messages.map((msg) => {
              const isUser = msg.sender === "user";
              const bot = !isUser ? memberById.get(msg.sender) : null;
              const dimmed = focusedBotId !== null && !isUser && msg.sender !== focusedBotId;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-1.5">
                    {msg.replyTo && (
                      <div className="inline-flex max-w-[85%] items-center gap-1.5 rounded-lg border border-line bg-bg/80 px-2.5 py-1 text-[12px] text-muted">
                        <Icon icon={ArrowTurnBackwardIcon} size={12} strokeWidth={2} className="shrink-0 text-subtle" />
                        <span className="font-medium text-fg">{msg.replyTo.author}:</span>
                        <span className="truncate">{msg.replyTo.excerpt}</span>
                      </div>
                    )}
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-fg px-4 py-2.5 text-[14px] leading-relaxed text-bg">
                      {msg.mentions && msg.mentions.length > 0 && (
                        <span className="mr-1.5 inline-flex flex-wrap gap-1 align-baseline">
                          {msg.mentions.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-accent-strong px-1.5 py-0.5 text-[12.5px] font-medium text-white"
                            >
                              {tag}
                            </span>
                          ))}
                        </span>
                      )}
                      <span>{msg.text}</span>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 transition-opacity duration-200 ${dimmed ? "opacity-35" : "opacity-100"}`}
                >
                  {bot && (
                    <div className="mt-0.5 shrink-0">
                      <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={28} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-medium text-fg">{bot?.name}</span>
                      {bot && (
                        <span className="rounded-md border border-line bg-bg px-1.5 py-0.5 text-[11px] text-muted">
                          {bot.model}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-subtle tabular-nums">{msg.time}</span>
                    </div>

                    {msg.replyTo && (
                      <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-bg/70 px-2.5 py-1 text-[12px] text-muted">
                        <Icon icon={ArrowTurnBackwardIcon} size={12} strokeWidth={2} className="shrink-0 text-subtle" />
                        <span className="font-medium text-fg">{msg.replyTo.author}:</span>
                        <span className="truncate">{msg.replyTo.excerpt}</span>
                      </div>
                    )}

                    <div className="mt-1.5 rounded-2xl rounded-tl-md border border-line bg-bg px-4 py-3 text-[14px] leading-relaxed text-fg/90">
                      <p>
                        {msg.text}
                        {msg.handoff && (
                          <span className="ml-1.5 inline-flex items-center rounded-md bg-accent/15 px-1.5 py-0.5 text-[12.5px] font-medium text-accent">
                            {msg.handoff}
                          </span>
                        )}
                      </p>
                      {msg.meta && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-muted">
                          <Icon icon={CheckmarkCircle02Icon} size={13} strokeWidth={2} className="text-emerald-500" />
                          <span>{msg.meta}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {room.silentNote && (
              <div className="flex items-center justify-center pt-1">
                <span className="rounded-full border border-line bg-bg px-3 py-1 text-[12px] text-muted">
                  {room.silentNote}
                </span>
              </div>
            )}
          </div>

          {/* Static composer bar matching real app feel */}
          <div className="border-t border-line bg-bg/70 px-5 py-3.5 sm:px-8">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel px-3.5 py-2.5">
              <span className="truncate text-[13.5px] text-subtle">{room.draftPlaceholder}</span>
              <span
                aria-hidden="true"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-fg text-bg"
              >
                <Icon icon={SentIcon} size={14} strokeWidth={2} />
              </span>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
