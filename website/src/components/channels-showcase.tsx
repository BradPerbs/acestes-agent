"use client";

import { useState } from "react";
import {
  Cancel01Icon,
  Copy01Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { SiteLocale } from "@/lib/i18n";
import { ChannelMark } from "./channel-mark";
import { Icon } from "./icon";
import { StillFace } from "./still-face";

export type ChannelId =
  | "telegram"
  | "slack"
  | "teams"
  | "discord"
  | "whatsapp"
  | "google_chat"
  | "matrix"
  | "webhook";

export type ChannelSpec = {
  id: ChannelId;
  name: string;
  badge: string;
  setup: string;
  surface: string;
  summary: string;
  handle: string;
  pairLabel: string;
  pairValue: string;
  userPrompt: string;
  botDiagnosis: string;
  command: string;
  host: string;
  botResult: string;
  defaultLive: boolean;
};

export const CHANNELS: ChannelSpec[] = [
  {
    id: "telegram",
    name: "Telegram",
    badge: "Desktop & Cloud",
    setup: "30 sec · @BotFather",
    surface: "Instant webhook (Cloud) or polling (Desktop)",
    summary: "Chat from phone or desktop with instant webhook delivery, 1-tap inline approval buttons, and scheduled job alerts.",
    handle: "@acestes_ops_bot",
    pairLabel: "Pairing command",
    pairValue: "/pair 482-917",
    userPrompt: "Is the shop API down? Customers say checkout timed out.",
    botDiagnosis: "nginx worker pool hit max_connections on prod-1 after last night's deploy. Reloading nginx with the new limit clears it.",
    command: "systemctl reload nginx && curl -sf https://api.tryacestes.com/health",
    host: "prod-1 · ubuntu",
    botResult: "Done. Health check is back to 200 OK (18 ms). I will keep watching it tonight.",
    defaultLive: true,
  },
  {
    id: "slack",
    name: "Slack",
    badge: "Desktop & Cloud",
    setup: "60 sec · 1-click App Manifest",
    surface: "Workspace DMs, @mentions & threaded replies",
    summary: "Drop a generated Slack App Manifest into your workspace for DMs, channel @mentions, and threaded replies.",
    handle: "#ops-alerts · @acestes",
    pairLabel: "Pairing command",
    pairValue: "/pair 914-308",
    userPrompt: "@acestes check why staging builds failed on main.",
    botDiagnosis: "CI failed on a stale lockfile hash in web-app. Ready to regenerate pnpm-lock.yaml and push a fix commit to staging.",
    command: "pnpm install --no-frozen-lockfile && git push origin fix/lockfile",
    host: "Cloud computer · linux",
    botResult: "Pushed fix/lockfile and re-ran CI. All 4 checks are green in thread.",
    defaultLive: true,
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    badge: "Cloud",
    setup: "60 sec · Workflows or Azure Bot",
    surface: "Power Automate workflow or full 2-way Azure Bot",
    summary: "Connect in 60 seconds with Teams Workflows / Power Automate, or wire a full 2-way Azure Bot for enterprise teams.",
    handle: "IT Helpdesk · Teams",
    pairLabel: "Workflow endpoint",
    pairValue: "https://cloud.tryacestes.com/ch/teams/t_84f2",
    userPrompt: "Rotate the staging TLS cert before Friday's cutover.",
    botDiagnosis: "Staging cert expires in 3 days. Ready to run certbot renew and verify the updated chain on edge-staging.",
    command: "certbot renew --cert-name staging.acme.io && nginx -s reload",
    host: "edge-staging · ubuntu",
    botResult: "Renewed staging.acme.io. Valid for 90 days and verified over TLS 1.3.",
    defaultLive: false,
  },
  {
    id: "discord",
    name: "Discord",
    badge: "Desktop & Cloud",
    setup: "45 sec · Slash commands",
    surface: "Serverless /ask, /pair and /status commands",
    summary: "Auto-registered slash commands (/ask, /pair, /status) in DMs and private servers with zero self-hosted bot process.",
    handle: "/ask · #deploy-bot",
    pairLabel: "Slash command",
    pairValue: "/pair 631-504",
    userPrompt: "/ask deploy the latest docs preview and drop the URL here.",
    botDiagnosis: "Docs repo has 3 new commits. Ready to build static output and publish preview to Cloudflare Pages.",
    command: "npm run build && wrangler pages deploy dist --branch preview",
    host: "Workstation PC · windows",
    botResult: "Preview is live at preview.docs-acme.pages.dev (37 routes built).",
    defaultLive: true,
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    badge: "Cloud",
    setup: "2 min · Meta Cloud API",
    surface: "Official WhatsApp Business Cloud API webhook",
    summary: "Message your personal bot directly over the official Meta WhatsApp Business Cloud API with 24/7 delivery.",
    handle: "+1 (555) 014-8820",
    pairLabel: "Pairing command",
    pairValue: "/pair 209-741",
    userPrompt: "Send me today's Stripe revenue and open support tickets.",
    botDiagnosis: "Pulled Stripe + Linear via connected MCP tools. Ready to post today's digest and flag 2 urgent tickets.",
    command: "mcp:stripe.balance_summary && mcp:linear.list_issues --priority urgent",
    host: "Acestes Cloud · 24/7",
    botResult: "Today: $4,280 net (+14% vs avg). 2 urgent tickets assigned to @oncall.",
    defaultLive: false,
  },
  {
    id: "google_chat",
    name: "Google Chat",
    badge: "Cloud",
    setup: "60 sec · Space webhook",
    surface: "Space webhook alerts or 2-way Service Account app",
    summary: "Stream scheduled digests into a Google Chat Space or connect a 2-way Service Account bot for Workspace teams.",
    handle: "Engineering Space",
    pairLabel: "Space webhook",
    pairValue: "https://cloud.tryacestes.com/ch/gchat/g_29a1",
    userPrompt: "Check disk usage across our Postgres replicas.",
    botDiagnosis: "db-replica-2 is at 86% on /var/lib/postgresql due to old WAL segments. Ready to archive and prune safely.",
    command: "pg_archivecleanup /var/lib/postgresql/16/wal 00000001000000A4",
    host: "db-replica-2 · debian",
    botResult: "Reclaimed 18.4 GB on db-replica-2. Disk usage is now down to 51%.",
    defaultLive: false,
  },
  {
    id: "matrix",
    name: "Matrix",
    badge: "Desktop & Cloud",
    setup: "45 sec · Homeserver token",
    surface: "matrix.org, Element, or self-hosted Synapse",
    summary: "Works with matrix.org, Element, or your own self-hosted Synapse homeserver with per-room pairing allowlists.",
    handle: "@acestes:matrix.org",
    pairLabel: "Pairing command",
    pairValue: "/pair 753-119",
    userPrompt: "Run the nightly backup restore verification now.",
    botDiagnosis: "Found latest 14.2 GB encrypted snapshot in S3. Ready to restore into an isolated container and run row checks.",
    command: "pg_restore --clean --dbname verify_tmp /tmp/nightly.dump",
    host: "MacBook Pro · Tailscale",
    botResult: "Restore verified cleanly: 14.2 GB, 0 checksum mismatches, temp DB dropped.",
    defaultLive: false,
  },
  {
    id: "webhook",
    name: "Webhook",
    badge: "Cloud",
    setup: "30 sec · HMAC HTTP POST",
    surface: "GitHub, Stripe, Linear, n8n, Zapier & custom HTTP",
    summary: "Trigger any bot from GitHub Actions, Stripe webhooks, Linear events, n8n, Zapier, or any signed HTTP POST.",
    handle: "POST /ch/webhook/wh_91c",
    pairLabel: "Webhook URL",
    pairValue: "https://cloud.tryacestes.com/ch/webhook/wh_91c",
    userPrompt: "POST { event: 'sentry.alert', service: 'checkout-api', rate: '4.2%' }",
    botDiagnosis: "Spike traces to NullPointerError in PR #418 (shipping-tax.ts:84). Ready to open a hotfix PR with a regression test.",
    command: "git checkout -b hotfix/tax-null && npm test && gh pr create",
    host: "Cloud computer · linux",
    botResult: "Opened PR #421 with unit test passing and posted summary to your callback URL.",
    defaultLive: true,
  },
];

export function ProviderGlyph({ id, size = 18 }: { id: ChannelId; size?: number }) {
  if (id === "telegram" || id === "slack" || id === "discord" || id === "matrix") {
    return <ChannelMark name={id} tone="color" size={size} className="text-fg" />;
  }
  if (id === "whatsapp") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#25D366"
          d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"
        />
      </svg>
    );
  }
  if (id === "google_chat") {
    return (
      <svg width={size} height={size} viewBox="0 0 479.4 500" aria-hidden="true">
        <path
          fill="#00AC47"
          d="M108.8,269.7V107.2h-71C16.9,107.2,0,124.2,0,145.1V481c0,16.9,20.4,25.3,32.3,13.4l78.1-78.1h222.4c20.9,0,37.8-16.9,37.8-37.8v-71H146.7C125.8,307.5,108.8,290.6,108.8,269.7z"
        />
        <path
          fill="#5BB974"
          d="M441.6,0H146.7c-20.9,0-37.8,16.9-37.8,37.8v69.4h223.9c20.9,0,37.8,16.9,37.8,37.8v162.4h71c20.9,0,37.8-16.9,37.8-37.8V37.8C479.4,16.9,462.5,0,441.6,0z"
        />
        <path
          fill="#00832D"
          d="M332.8,107.2H108.8v162.4c0,20.9,16.9,37.8,37.8,37.8h223.9V145.1C370.6,124.2,353.7,107.2,332.8,107.2z"
        />
      </svg>
    );
  }
  if (id === "teams") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="19" cy="6.5" r="2.2" fill="#5059C9" />
        <path fill="#5059C9" d="M16.2 9.8h4.5a1.5 1.5 0 0 1 1.5 1.5v4.3a3.2 3.2 0 0 1-3.2 3.2h-2.8V9.8z" />
        <circle cx="13.5" cy="5.5" r="2.7" fill="#7B83EB" />
        <path fill="#7B83EB" d="M9.5 9.4h7.2a1.6 1.6 0 0 1 1.6 1.6v5.2a4.6 4.6 0 0 1-4.6 4.6h-.6a4.6 4.6 0 0 1-4.6-4.6v-5.2a1.6 1.6 0 0 1 1-1.6z" />
        <rect x="2" y="6.5" width="11" height="11" rx="1.8" fill="#4B53BC" />
        <path fill="#FFFFFF" d="M4.8 9.4h5.4v1.35H8.25v4.85H6.75v-4.85H4.8V9.4z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-violet-500 dark:text-violet-400" aria-hidden="true">
      <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
      <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
      <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8" />
    </svg>
  );
}

function MiniToggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-fg" : "bg-black/15 dark:bg-white/15"
      }`}
    >
      <span
        className={`inline-block size-[14px] rounded-full transition-transform duration-200 ${
          checked ? "translate-x-[19px] bg-bg" : "translate-x-[3px] bg-white dark:bg-neutral-300"
        }`}
      />
    </button>
  );
}

export function ChannelsShowcase({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const [selectedId, setSelectedId] = useState<ChannelId>("telegram");
  const [liveMap, setLiveMap] = useState<Record<ChannelId, boolean>>({
    telegram: true,
    slack: true,
    teams: false,
    discord: true,
    whatsapp: false,
    google_chat: false,
    matrix: false,
    webhook: true,
  });
  const [jobAlerts, setJobAlerts] = useState<Record<ChannelId, boolean>>({
    telegram: true,
    slack: true,
    teams: true,
    discord: false,
    whatsapp: true,
    google_chat: true,
    matrix: false,
    webhook: true,
  });
  const [approvals, setApprovals] = useState<Record<string, "waiting" | "approved" | "declined">>({});
  const [copiedId, setCopiedId] = useState<string>("");

  const active = CHANNELS.find((c) => c.id === selectedId) ?? CHANNELS[0];
  const approval = approvals[active.id] ?? "waiting";
  const liveCount = Object.values(liveMap).filter(Boolean).length;

  const copyPair = async () => {
    try {
      await navigator.clipboard.writeText(active.pairValue);
    } catch {
      // Clipboard may be unavailable in restricted contexts; still confirm click visually.
    }
    setCopiedId(active.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === active.id ? "" : cur)), 1600);
  };

  return (
    <div className="matte-card overflow-hidden p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Real AgentChannelsSection list (all 8 channels) */}
        <div className="flex flex-col rounded-[22px] bg-[#f4f5f7] p-3 dark:bg-[#131315] lg:col-span-5">
          <div className="flex items-center justify-between px-2 pt-1 pb-2.5">
            <div>
              <p className="text-[13px] font-semibold text-fg">{zh ? "机器人消息渠道" : "Agent channels"}</p>
              <p className="text-[11.5px] text-subtle">
                {zh ? "点击任意渠道查看配对方式与聊天内审批" : "Select any channel to inspect pairing and live approval"}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted tabular-nums dark:bg-[#1c1c1e]">
              {zh ? `${liveCount} 个在线` : `${liveCount} live`}
            </span>
          </div>

          <div className="space-y-1.5">
            {CHANNELS.map((ch) => {
              const isSelected = ch.id === active.id;
              const isLive = liveMap[ch.id];
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "bg-white shadow-xs ring-1 ring-black/[0.06] dark:bg-[#27272a] dark:ring-white/[0.08]"
                      : "bg-white/60 hover:bg-white dark:bg-[#1c1c1e]/80 dark:hover:bg-[#1c1c1e]"
                  }`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-black/[0.04] dark:bg-black/25">
                    <ProviderGlyph id={ch.id} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-fg">{ch.name}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
                          isLive ? "text-emerald-600 dark:text-emerald-400" : "text-subtle"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${
                            isLive ? "bg-emerald-500" : "bg-black/20 dark:bg-white/20"
                          }`}
                        />
                        {isLive ? (zh ? "已连接" : "Live") : zh ? "就绪" : "Ready"}
                      </span>
                    </span>
                    <span className="block truncate text-[11px] text-subtle">{ch.setup}</span>
                  </span>
                  <span className="hidden shrink-0 rounded-md bg-black/[0.045] px-2 py-0.5 text-[10.5px] font-medium text-muted dark:bg-white/[0.06] sm:inline-block">
                    {ch.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active channel settings + interactive chat & approval preview */}
        <div className="flex flex-col gap-3 rounded-[22px] bg-[#f4f5f7] p-4 dark:bg-[#131315] sm:p-5 lg:col-span-7">
          {/* Header bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-white px-4 py-3.5 dark:bg-[#1c1c1e]">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-black/[0.04] dark:bg-[#27272a]">
                <ProviderGlyph id={active.id} size={20} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[15px] font-semibold text-fg">{active.name}</h3>
                  <span className="truncate font-mono text-[11.5px] text-subtle">{active.handle}</span>
                </div>
                <p className="truncate text-[12px] text-muted">{active.surface}</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-[12px] text-muted">
                <span>{zh ? "启用" : "Active"}</span>
                <MiniToggle
                  checked={liveMap[active.id]}
                  onChange={() => setLiveMap((prev) => ({ ...prev, [active.id]: !prev[active.id] }))}
                  label={zh ? `切换 ${active.name} 启用状态` : `Toggle ${active.name} active`}
                />
              </div>
              <div className="hidden items-center gap-2 text-[12px] text-muted sm:flex">
                <span>{zh ? "任务通知" : "Job alerts"}</span>
                <MiniToggle
                  checked={jobAlerts[active.id]}
                  onChange={() => setJobAlerts((prev) => ({ ...prev, [active.id]: !prev[active.id] }))}
                  label={zh ? `切换 ${active.name} 任务通知` : `Toggle ${active.name} job alerts`}
                />
              </div>
            </div>
          </div>

          {/* Pairing / endpoint copy row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] bg-white px-4 py-3 dark:bg-[#1c1c1e]">
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-subtle">{active.pairLabel}</span>
              <code className="mt-0.5 block truncate font-mono text-[12.5px] text-fg">{active.pairValue}</code>
            </div>
            <button
              type="button"
              onClick={() => void copyPair()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-black/[0.05] px-3 text-[12px] font-medium text-fg transition-colors hover:bg-black/[0.09] dark:bg-[#27272a] dark:hover:bg-[#323236]"
            >
              <Icon
                icon={copiedId === active.id ? Tick02Icon : Copy01Icon}
                size={13}
                strokeWidth={2}
                className={copiedId === active.id ? "text-emerald-500" : "text-muted"}
              />
              <span>{copiedId === active.id ? (zh ? "已复制" : "Copied") : zh ? "复制" : "Copy"}</span>
            </button>
          </div>

          {/* Live conversation & inline approval card */}
          <div className="flex flex-1 flex-col justify-between gap-3 rounded-[18px] bg-white p-4 dark:bg-[#1c1c1e]">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5 dark:border-white/[0.07]">
              <div className="flex items-center gap-2">
                <StillFace shape="spark" from="#7C3AED" to="#C084FC" size={18} />
                <span className="text-[12.5px] font-semibold text-fg">Palinurus</span>
                <span className="text-[11.5px] text-subtle">in {active.name}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {zh ? "已配对并加密" : "Paired & encrypted"}
              </span>
            </div>

            <div className="space-y-3 py-1">
              {/* Inbound user message */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-fg px-3.5 py-2.5 text-[13px] leading-relaxed text-bg">
                  {active.userPrompt}
                </div>
              </div>

              {/* Bot diagnosis + interactive inline approval */}
              <div className="max-w-[92%] space-y-2.5">
                <div className="rounded-2xl rounded-bl-md bg-[#f4f5f7] px-3.5 py-2.5 text-[13px] leading-relaxed text-fg dark:bg-[#27272a]/70">
                  {active.botDiagnosis}
                </div>

                {approval === "waiting" ? (
                  <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-[#f8f9fb] dark:border-[#323236] dark:bg-[#131315]">
                    <div className="flex h-8 items-center gap-2 border-b border-black/[0.06] px-3 dark:border-[#27272a]">
                      <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span className="text-[11.5px] font-semibold text-fg">
                        {zh ? "请求审批" : "Approval requested"}
                      </span>
                      <span className="truncate text-[11px] text-subtle">{active.host}</span>
                    </div>
                    <div className="space-y-2 p-2.5">
                      <div className="overflow-x-auto rounded-lg bg-black/[0.045] px-2.5 py-2 font-mono text-[11px] text-fg dark:bg-black/40 dark:text-gray-200">
                        {active.command}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setApprovals((p) => ({ ...p, [active.id]: "approved" }))}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-fg px-3 text-[12px] font-medium text-bg transition-opacity hover:opacity-90"
                        >
                          <Icon icon={Tick02Icon} size={13} strokeWidth={2.4} />
                          <span>{zh ? "批准" : "Approve"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setApprovals((p) => ({ ...p, [active.id]: "declined" }))}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-black/[0.06] px-3 text-[12px] font-medium text-fg transition-colors hover:bg-black/[0.1] dark:bg-[#27272a] dark:hover:bg-[#323236]"
                        >
                          <Icon icon={Cancel01Icon} size={13} strokeWidth={2.2} />
                          <span>{zh ? "拒绝" : "Decline"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex h-9 items-center gap-2 rounded-xl bg-[#f4f5f7] px-3 dark:bg-[#131315]">
                      <span
                        className={`size-1.5 shrink-0 rounded-full ${
                          approval === "approved" ? "bg-emerald-500" : "bg-neutral-500"
                        }`}
                      />
                      <span className="shrink-0 text-[11.5px] font-medium text-fg">
                        {approval === "approved"
                          ? zh
                            ? "已在聊天中批准"
                            : "Approved in chat"
                          : zh
                            ? "已在聊天中拒绝"
                            : "Declined in chat"}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-subtle">
                        {active.command}
                      </span>
                      <button
                        type="button"
                        onClick={() => setApprovals((p) => ({ ...p, [active.id]: "waiting" }))}
                        className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-fg hover:opacity-75"
                      >
                        <Icon icon={RefreshIcon} size={11} strokeWidth={2} />
                        <span>{zh ? "重放" : "Replay"}</span>
                      </button>
                    </div>
                    <div className="rounded-2xl rounded-bl-md bg-[#f4f5f7] px-3.5 py-2.5 text-[13px] leading-relaxed text-fg dark:bg-[#27272a]/70">
                      {approval === "approved"
                        ? active.botResult
                        : zh
                          ? `收到，已停止执行，未对 ${active.host} 做任何改动。`
                          : `Understood. Stopped without running any changes on ${active.host}.`}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5 text-[11.5px] text-subtle dark:border-white/[0.07]">
              <span>
                {zh
                  ? "令牌采用 AES-256-GCM 加密保存，并仅绑定单个机器人。"
                  : "Tokens encrypted with AES-256-GCM and bound to one bot."}
              </span>
              <span>{zh ? "随时发送 /status 查询" : "Send /status anytime"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
