"use client";

import { useState } from "react";
import {
  ArrowDown01Icon,
  ArrowTurnBackwardIcon,
  Attachment01Icon,
  BrainIcon,
  CreditCardIcon,
  File01Icon,
  ImageAdd01Icon,
  KanbanIcon,
  Layers01Icon,
  Mic01Icon,
  MoreHorizontalIcon,
  PlugSocketIcon,
  PlusSignIcon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import type { ShapeId } from "@/lib/face/renderer";
import { homeHref, type SiteLocale } from "@/lib/i18n";
import { Section } from "../frame";
import { Icon } from "../icon";
import { StillFace } from "../still-face";
import { ButtonLink } from "../ui";

const RAISED = "#0a0a0a";
const CONTROL = "#141414";
const GROUND = "linear-gradient(to bottom, rgb(255 255 255 / 0.025), rgb(255 255 255 / 0) 420px)";

type BotMember = {
  id: string;
  name: string;
  shape: ShapeId;
  from: string;
  to: string;
};

type ChatMessage = {
  id: string;
  sender: "user" | string;
  replyTo?: { author: string; excerpt: string };
  mention?: string;
  text: string;
  handoff?: string;
};

type GroupRoom = {
  id: string;
  name: string;
  preview: string;
  time: string;
  members: BotMember[];
  silentNote?: string;
  messages: ChatMessage[];
};

const BOTS: Record<string, BotMember> = {
  ace: { id: "ace", name: "Ace", shape: "squircle", from: "#7C3AED", to: "#C084FC" },
  palinurus: { id: "palinurus", name: "Palinurus", shape: "hex", from: "#0284C7", to: "#38BDF8" },
  achates: { id: "achates", name: "Achates", shape: "orb", from: "#059669", to: "#34D399" },
  backups: { id: "backups", name: "Backup Checker", shape: "pebble", from: "#4F46E5", to: "#818CF8" },
  chief: { id: "chief", name: "Chief of Staff", shape: "halo", from: "#D97706", to: "#FBBF24" },
  sales: { id: "sales", name: "Sales Desk", shape: "diamond", from: "#E11D48", to: "#FB7185" },
};

const ROOMS: GroupRoom[] = [
  {
    id: "release",
    name: "Release squad",
    preview: "Achates: Full checkout passed in 1.4s.",
    time: "10:16",
    members: [BOTS.palinurus, BOTS.ace, BOTS.achates],
    messages: [
      {
        id: "r1",
        sender: "user",
        mention: "@Palinurus",
        text: "Checkout started timing out on staging after deploy #218. Find the cause and get a fix verified.",
      },
      {
        id: "r2",
        sender: "palinurus",
        text: "Checked logs on staging-2. Requests stall on the session lock in checkout.ts:142.",
        handoff: "@Ace",
      },
      {
        id: "r3",
        sender: "ace",
        replyTo: { author: "Palinurus", excerpt: "Requests stall on the session lock in checkout.ts:142." },
        text: "Fixed the lock release on error, ran all 24 checkout tests, and pushed fix/checkout-lock.",
        handoff: "@Achates",
      },
      {
        id: "r4",
        sender: "achates",
        text: "Ran a full cart-to-receipt checkout in a real browser on staging. Completed in 1.4s with zero errors.",
      },
    ],
  },
  {
    id: "ops",
    name: "Ops war room",
    preview: "Achates: Live endpoints back under 140ms.",
    time: "09:13",
    members: [BOTS.palinurus, BOTS.achates, BOTS.backups],
    silentNote: "Backup Checker stayed quiet",
    messages: [
      {
        id: "o1",
        sender: "user",
        text: "Why did API latency jump at 09:10?",
      },
      {
        id: "o2",
        sender: "palinurus",
        text: "Postgres autovacuum ran on db-01 while a large export held a read lock. Cleared at 09:11, CPU is back to 18%.",
        handoff: "@Achates",
      },
      {
        id: "o3",
        sender: "achates",
        text: "Confirmed live endpoints on tryacestes.com are back under 140ms p95 across 10 checks.",
      },
    ],
  },
  {
    id: "morning",
    name: "Morning desk",
    preview: "Sales Desk: Sent to Dana with Mark on CC.",
    time: "08:03",
    members: [BOTS.chief, BOTS.sales, BOTS.ace],
    messages: [
      {
        id: "m1",
        sender: "user",
        mention: "@everyone",
        text: "What needs me before noon?",
      },
      {
        id: "m2",
        sender: "chief",
        text: "Two calls today: Design review at 10:30 and Brightside Health at 14:00. Pre-call notes are in Notion.",
      },
      {
        id: "m3",
        sender: "sales",
        text: "Dana Kim at Brightside asked for 180-seat pricing. Drafted a reply in Gmail and logged the deal in HubSpot.",
      },
      {
        id: "m4",
        sender: "user",
        replyTo: { author: "Sales Desk", excerpt: "Dana Kim at Brightside asked for 180-seat pricing..." },
        text: "Send that draft and CC Mark.",
      },
      {
        id: "m5",
        sender: "sales",
        text: "Sent to Dana with Mark on CC and moved the HubSpot deal to Proposal sent.",
      },
    ],
  },
];

const ROOMS_ZH: GroupRoom[] = [
  {
    id: "release",
    name: "发布小组",
    preview: "Achates：完整结账流程 1.4 秒通过。",
    time: "10:16",
    members: [BOTS.palinurus, BOTS.ace, BOTS.achates],
    messages: [
      {
        id: "r1",
        sender: "user",
        mention: "@Palinurus",
        text: "第 218 次发布后，测试环境的结账接口开始超时。查出原因并把修复验证通过。",
      },
      {
        id: "r2",
        sender: "palinurus",
        text: "已排查 staging-2 日志。请求卡在 checkout.ts:142 的会话锁上。",
        handoff: "@Ace",
      },
      {
        id: "r3",
        sender: "ace",
        replyTo: { author: "Palinurus", excerpt: "请求卡在 checkout.ts:142 的会话锁上。" },
        text: "已修复异常路径上的锁释放，跑通全部 24 项结账测试，并推送了 fix/checkout-lock。",
        handoff: "@Achates",
      },
      {
        id: "r4",
        sender: "achates",
        text: "已在测试环境的真实浏览器里跑完加购到回执全流程，耗时 1.4 秒，零报错。",
      },
    ],
  },
  {
    id: "ops",
    name: "运维作战室",
    preview: "Achates：线上接口恢复到 140ms 以内。",
    time: "09:13",
    members: [BOTS.palinurus, BOTS.achates, BOTS.backups],
    silentNote: "Backup Checker 保持静默",
    messages: [
      {
        id: "o1",
        sender: "user",
        text: "09:10 的时候 API 延迟为什么突然飙升？",
      },
      {
        id: "o2",
        sender: "palinurus",
        text: "db-01 上有一笔大导出任务占着读锁，同时触发了 Postgres autovacuum。09:11 已解除，CPU 回到 18%。",
        handoff: "@Achates",
      },
      {
        id: "o3",
        sender: "achates",
        text: "已连续巡检 10 次，tryacestes.com 线上接口 p95 恢复在 140ms 以内。",
      },
    ],
  },
  {
    id: "morning",
    name: "早间工作台",
    preview: "Sales Desk：已发给 Dana 并抄送 Mark。",
    time: "08:03",
    members: [BOTS.chief, BOTS.sales, BOTS.ace],
    messages: [
      {
        id: "m1",
        sender: "user",
        mention: "@所有人",
        text: "中午前有哪些事情需要我处理？",
      },
      {
        id: "m2",
        sender: "chief",
        text: "今天有两场会：10:30 设计评审、14:00 Brightside Health 沟通。会前纪要已写进 Notion。",
      },
      {
        id: "m3",
        sender: "sales",
        text: "Brightside 的 Dana Kim 询问 180 席位报价。已在 Gmail 起草回复，并把商机录进 HubSpot。",
      },
      {
        id: "m4",
        sender: "user",
        replyTo: { author: "Sales Desk", excerpt: "Brightside 的 Dana Kim 询问 180 席位报价..." },
        text: "把那封草稿发出去，抄送 Mark。",
      },
      {
        id: "m5",
        sender: "sales",
        text: "已发送给 Dana 并抄送 Mark，同时把 HubSpot 商机阶段更新为“已发方案”。",
      },
    ],
  },
];

function GroupAvatarStack({ members, size = 34 }: { members: BotMember[]; size?: number }) {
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

export function GroupChats({ locale = "en" }: { locale?: SiteLocale }) {
  const isZh = locale === "zh";
  const rooms = isZh ? ROOMS_ZH : ROOMS;
  const [roomId, setRoomId] = useState<string>(rooms[0].id);
  const [focusedBotId, setFocusedBotId] = useState<string | null>(null);

  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const memberById = new Map(room.members.map((m) => [m.id, m]));

  const selectRoom = (id: string) => {
    setRoomId(id);
    setFocusedBotId(null);
  };

  return (
    <Section id="groups" label={isZh ? "多机器人群聊" : "Multi-bot group chats"}>
      <div className="flex flex-col justify-between gap-6 border-b border-line px-5 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:px-12">
        <div className="max-w-[960px]">
          <h2 className="font-display text-[32px] leading-[1.06] font-medium tracking-[-0.03em] sm:text-[42px]">
            <span className="block text-fg">
              {isZh ? "把你的机器人放进同一个群聊。" : "Put your bots in one room."}
            </span>
            <span className="block text-muted">
              {isZh
                ? "用 @ 指定成员、直接回复任意消息，或让它们自动交接任务。"
                : "Tag one with @, reply to any message, or let them hand work off."}
            </span>
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ButtonLink href={homeHref(locale, "download")} variant="outline" size="md" arrow>
            {isZh ? "体验群聊协作" : "Try group chats"}
          </ButtonLink>
        </div>
      </div>

      {/* Real Acestes Cloud shell */}
      <div className="px-3 py-8 sm:px-8 sm:py-12 lg:px-12">
        <div
          className="mx-auto flex max-w-[1140px] flex-col overflow-hidden rounded-[20px] bg-black p-3 text-white ring-1 ring-black/10 dark:ring-white/[0.1]"
          style={{ backgroundColor: "#000", backgroundImage: GROUND }}
        >
          <div className="flex min-h-[560px] flex-col gap-3 lg:flex-row">
            {/* Real Acestes Cloud Sidebar (left icon rail + Groups column on flat #000 ground) */}
            <nav
              aria-label={isZh ? "群聊列表" : "Group chats"}
              className="flex shrink-0 flex-col lg:w-[272px] lg:flex-row"
            >
              {/* Left 44px icon rail (desktop) */}
              <div className="hidden w-[44px] shrink-0 flex-col items-center border-r border-white/[0.08] pr-1.5 lg:flex">
                <div className="flex flex-col items-center gap-1">
                  {[Layers01Icon, KanbanIcon, PlugSocketIcon, MoreHorizontalIcon].map((ic, i) => (
                    <span key={i} className="grid size-8 place-items-center rounded-xl text-neutral-500">
                      <Icon icon={ic} size={17} strokeWidth={1.65} />
                    </span>
                  ))}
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

              {/* Groups list column */}
              <div className="flex min-w-0 flex-1 flex-col lg:pl-2">
                <div className="mx-1 flex h-9 shrink-0 items-center gap-0.5">
                  <span className="flex-1 truncate px-1.5 text-[15px] leading-5 font-semibold tracking-[-0.015em] text-white">
                    {isZh ? "群聊" : "Groups"}
                  </span>
                  <span className="grid size-7 place-items-center rounded-full text-neutral-500">
                    <Icon icon={PlusSignIcon} size={15} strokeWidth={2} />
                  </span>
                  <span className="grid size-7 place-items-center rounded-full text-neutral-500">
                    <Icon icon={Search01Icon} size={15} strokeWidth={2} />
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label={isZh ? "示例群聊房间" : "Example group rooms"}
                  className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-3 lg:grid-cols-1 lg:gap-0.5"
                >
                  {rooms.map((item) => {
                    const active = item.id === room.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => selectRoom(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-[12px] px-2 py-2 text-left transition-colors ${
                          active
                            ? "bg-[#141414]/90 text-white"
                            : "text-neutral-400 hover:bg-[#141414]/50 hover:text-neutral-200"
                        }`}
                      >
                        <GroupAvatarStack members={item.members} size={32} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span
                              className={`truncate text-[13px] leading-[18px] font-semibold ${
                                active ? "text-white" : "text-neutral-200"
                              }`}
                            >
                              {item.name}
                            </span>
                            <span className="shrink-0 text-[11px] leading-4 text-neutral-500 tabular-nums">
                              {item.time}
                            </span>
                          </span>
                          <span className="mt-0.5 truncate text-[12px] leading-4 text-neutral-400">
                            {item.preview}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </nav>

            {/* Unified #0a0a0a Conversation Card (exact CloudConversationView) */}
            <div
              className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[16px]"
              style={{ background: RAISED }}
            >
              {/* Subtle top blur veil */}
              <div className="app-chat-top-veil" aria-hidden="true">
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-1" />
                <div className="app-chat-top-veil-blur app-chat-top-veil-blur-2" />
                <div className="app-chat-top-veil-scrim" />
              </div>

              {/* Floating top-center GroupAvatar + room pill */}
              <div className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
                <GroupAvatarStack members={room.members} size={34} />
                <span className="-mt-0.5 rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[11.5px] leading-4 font-medium tracking-[-0.01em] text-white backdrop-blur-sm">
                  {room.name}
                </span>
              </div>

              {/* Top-right compact member filter pills (matching :5173 / Computer pill style) */}
              <div className="relative z-20 flex flex-wrap items-center justify-end gap-1 px-3 pt-3 sm:absolute sm:top-3 sm:right-3 sm:p-0">
                {room.members.map((m) => {
                  const selected = focusedBotId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFocusedBotId(selected ? null : m.id)}
                      className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                        selected
                          ? "border-white/[0.2] bg-white/[0.12] text-white"
                          : "border-white/[0.08] bg-transparent text-neutral-400 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <StillFace shape={m.shape} from={m.from} to={m.to} size={13} />
                      <span>@{m.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Minimal Bots-mode transcript (borderless bubbles matching Transcript.jsx) */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div key={room.id} className="mx-auto flex w-full max-w-[600px] flex-1 flex-col gap-3 px-4 pt-14 pb-3 sm:pt-20">
                  {room.messages.map((msg) => {
                    const isUser = msg.sender === "user";
                    const bot = !isUser ? memberById.get(msg.sender) : null;
                    const dimmed = focusedBotId !== null && !isUser && msg.sender !== focusedBotId;

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex flex-col items-end gap-1">
                          {msg.replyTo && (
                            <div className="inline-flex max-w-[85%] items-center gap-1.5 border-l-2 border-white/25 pl-2 text-[11.5px] text-neutral-400">
                              <Icon icon={ArrowTurnBackwardIcon} size={11} strokeWidth={2} className="shrink-0" />
                              <span className="font-medium text-neutral-300">{msg.replyTo.author}</span>
                              <span className="truncate">{msg.replyTo.excerpt}</span>
                            </div>
                          )}
                          <div className="max-w-[85%] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[13px] leading-relaxed text-black">
                            {msg.mention && (
                              <span className="mr-1.5 inline-block rounded-md bg-violet-600 px-1.5 py-0.5 text-[11.5px] font-medium text-white">
                                {msg.mention}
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
                        className={`flex flex-col items-start transition-opacity duration-200 ${dimmed ? "opacity-30" : "opacity-100"}`}
                      >
                        {bot && (
                          <div className="mb-1 ml-1 inline-flex items-center gap-1.5">
                            <StillFace shape={bot.shape} from={bot.from} to={bot.to} size={18} />
                            <span className="text-[11.5px] font-semibold text-neutral-300">{bot.name}</span>
                          </div>
                        )}

                        {msg.replyTo && (
                          <div className="mb-1 ml-1 inline-flex max-w-[90%] items-center gap-1.5 border-l-2 border-white/20 pl-2 text-[11.5px] text-neutral-400">
                            <span className="font-medium text-neutral-300">{msg.replyTo.author}</span>
                            <span className="truncate">{msg.replyTo.excerpt}</span>
                          </div>
                        )}

                        <div className="max-w-[90%] rounded-[20px] rounded-bl-md bg-white/[0.055] px-3.5 py-2.5 text-[13px] leading-[1.6] text-gray-200">
                          {msg.text}
                          {msg.handoff && (
                            <span className="ml-1.5 inline-block rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[11.5px] font-medium text-violet-300">
                              {msg.handoff}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {room.silentNote && (
                    <p className="pt-1 text-center text-[11.5px] text-neutral-500">{room.silentNote}</p>
                  )}
                </div>
              </div>

              {/* Exact Acestes Cloud Composer */}
              <div className="mx-auto w-full max-w-[600px] shrink-0 px-3 pt-1 pb-3">
                <div className="w-full rounded-[20px] border border-white/[0.07] bg-white/[0.025] p-1">
                  <div className="relative rounded-2xl border bg-white/[0.035]" style={{ borderColor: CONTROL }}>
                    <div className="min-h-[2.4rem] px-3.5 pt-2.5 pb-1 text-[13px] text-neutral-500">
                      {isZh
                        ? `给 ${room.name} 发消息... 输入 @ 提及机器人`
                        : `Message ${room.name}... type @ to mention a bot`}
                    </div>
                    <div className="flex items-center gap-1 px-2 pb-1.5">
                      <span className="flex h-7 items-center gap-0.5 rounded-xl pr-1 pl-1.5 text-neutral-500">
                        <Icon icon={Shield01Icon} size={14} strokeWidth={1.5} />
                        <Icon icon={ArrowDown01Icon} size={11} strokeWidth={2} className="opacity-60" />
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-sm font-semibold text-neutral-400">
                        /
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-sm font-semibold text-violet-300">
                        @
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                        <Icon icon={Attachment01Icon} size={15} strokeWidth={2} />
                      </span>
                      <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                        <Icon icon={ImageAdd01Icon} size={15} strokeWidth={2} />
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        <span className="grid size-7 place-items-center rounded-full text-neutral-400">
                          <Icon icon={Mic01Icon} size={15} strokeWidth={2} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
