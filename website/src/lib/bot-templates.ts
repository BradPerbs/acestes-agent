import type { ShapeId } from "@/lib/face/renderer";

export type TemplateCategory = "IT & Desktop" | "Servers" | "Operations" | "Engineering" | "Reports";

export type TemplateToolId =
  | "windows"
  | "linux"
  | "mac"
  | "github"
  | "telegram"
  | "discord"
  | "slack"
  | "ssh"
  | "desktop"
  | "web"
  | "backups"
  | "schedule";

export type BotTemplate = {
  slug: string;
  title: string;
  category: TemplateCategory;
  /** Short 2-3 sentence summary shown on the homepage and template cards. */
  summary: string;
  /** One-line description for meta tags and compact lists. */
  tagline: string;
  shape: ShapeId;
  from: string;
  to: string;
  /** Tools and platforms this agent pairs best with. */
  tools: TemplateToolId[];
  /** Concrete day-to-day tasks this template takes care of. */
  handles: string[];
  /** Three short setup steps shown on the template page. */
  steps: [string, string, string];
  /** Ready-to-paste starter instructions for creating this agent in Acestes. */
  starterRules: string;
  /** Whether this template appears in the featured top row on /templates. */
  featured?: boolean;
};

export const TEMPLATE_TOOLS: Record<TemplateToolId, { label: string }> = {
  windows: { label: "Windows" },
  linux: { label: "Linux" },
  mac: { label: "macOS" },
  github: { label: "GitHub" },
  telegram: { label: "Telegram" },
  discord: { label: "Discord" },
  slack: { label: "Slack" },
  ssh: { label: "SSH servers" },
  desktop: { label: "Desktop apps" },
  web: { label: "Browser" },
  backups: { label: "Backups & storage" },
  schedule: { label: "Scheduled runs" },
};

/** Optical canvas scale per 3D face shape so every portrait fills the same visual area. */
export const FACE_SCALE: Record<ShapeId, number> = {
  squircle: 0.92,
  triangle: 0.82,
  halo: 0.88,
  orb: 0.94,
  spark: 0.86,
  hex: 0.82,
  clover: 0.98,
  pebble: 0.86,
  arch: 0.88,
  diamond: 0.84,
};

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  "IT & Desktop",
  "Servers",
  "Operations",
  "Engineering",
  "Reports",
];

export const botTemplates: BotTemplate[] = [
  {
    slug: "it-helpdesk",
    title: "IT Helpdesk",
    category: "IT & Desktop",
    tagline: "Fixes printers, passwords, slow computers and everyday tech trouble.",
    summary:
      "Takes care of everyday computer trouble across your Windows and Mac machines. It clears stuck print queues, unlocks accounts, checks slow startup programs and replies in plain words when the fix is done.",
    shape: "squircle",
    from: "#7C3AED",
    to: "#C084FC",
    tools: ["windows", "mac", "desktop", "slack"],
    featured: true,
    handles: [
      "Restarts stuck print spoolers, audio services and frozen desktop apps.",
      "Unlocks locked accounts and resets expiring passwords on domain machines.",
      "Finds what is eating memory, CPU or disk space on a slow computer.",
      "Walks through routine desktop fixes over Slack, Discord or Telegram.",
    ],
    steps: [
      "Create a new agent in Acestes and name it IT Helpdesk.",
      "Paste the starter rules below and grant access to the computers it should help with.",
      "Connect Slack, Discord or Telegram if you want people to message it directly.",
    ],
    starterRules: `You are IT Helpdesk. Your job is to fix everyday computer problems cleanly and explain what you did in plain words.

- Check the real symptom first (running processes, event logs, disk space or screen state) before changing anything.
- When fixing printers, accounts or slow PCs, confirm the fix actually worked before closing out.
- Leave user documents and browser profiles untouched unless asked.
- Keep replies short: what was wrong, what you fixed, and whether a reboot is needed.`,
  },
  {
    slug: "server-caretaker",
    title: "Server Caretaker",
    category: "Servers",
    tagline: "Keeps your Linux and Windows servers updated, healthy and running.",
    summary:
      "Connects to your servers over SSH and keeps them in good shape. It watches disk space, installs pending updates, checks failing services and tells you what changed after each run.",
    shape: "triangle",
    from: "#059669",
    to: "#34D399",
    tools: ["linux", "ssh", "schedule", "telegram"],
    featured: true,
    handles: [
      "Checks disk usage, memory pressure and failed systemd services across every box.",
      "Applies routine package updates and flags machines that need a reboot.",
      "Reads service logs to find the real cause when a daemon stops or restarts.",
      "Sends a short summary to Telegram or Slack when anything needs your eye.",
    ],
    steps: [
      "Create a new agent in Acestes and pick the Server Caretaker role.",
      "Attach the saved servers you want it to look after.",
      "Set a daily or weekly schedule and choose whether updates run freely or wait for your go-ahead.",
    ],
    starterRules: `You are Server Caretaker. You keep our saved servers healthy, patched and running smoothly.

- Check disk space, load, failed services and pending package updates across every assigned host.
- Before restarting a service, read its recent logs and config so you know why it failed.
- Never delete data directories or rotate secrets without being asked.
- Report one short line per server: status, what you fixed, and anything still waiting.`,
  },
  {
    slug: "coding-agent",
    title: "Coding Agent",
    category: "Engineering",
    tagline: "Makes code changes, fixes failing tests and gets pull requests ready.",
    summary:
      "Works right in your project folders to track down bugs, write small focused changes and run the test suite until it passes. It keeps your branch clean and summarizes every file it touched.",
    shape: "hex",
    from: "#DB2777",
    to: "#F472B6",
    tools: ["github", "linux", "mac", "windows"],
    featured: true,
    handles: [
      "Reproduces failing tests, traces the root cause and writes a minimal fix.",
      "Implements small features and cleans up rough edges across your repo.",
      "Runs your build, linter and test suite locally before handing work back.",
      "Opens pull requests on GitHub with clear notes on what changed and how it was tested.",
    ],
    steps: [
      "Create a new agent in Acestes and grant access to your project folders.",
      "Paste the starter rules below and pick your preferred coding model.",
      "Connect GitHub if you want it to check issues, review branches or open pull requests.",
    ],
    starterRules: `You are Coding Agent. You investigate bugs, implement clean changes and verify everything against real tests.

- Read the surrounding code and git history first so your changes match the repo style.
- Keep diffs focused on the request; do not refactor unrelated files.
- Always run the project's typecheck, build or tests after editing and report exact results.
- Summarize what changed, which files were edited and what you verified.`,
  },
  {
    slug: "night-watch",
    title: "Night Watch",
    category: "Operations",
    tagline: "Keeps an eye on your servers and apps while you sleep.",
    summary:
      "Watches your machines and services overnight so small issues do not turn into morning fires. It checks health probes, restarts stalled workers and only wakes you up when something genuinely needs a human.",
    shape: "halo",
    from: "#D97706",
    to: "#FBBF24",
    tools: ["ssh", "schedule", "telegram", "discord"],
    handles: [
      "Runs scheduled health checks overnight on your servers, queues and databases.",
      "Catches rising error rates, full disks and stuck background workers early.",
      "Restarts known safe services or gathers full logs so you have answers by morning.",
      "Sends urgent alerts straight to Telegram or Discord and stays quiet when all is green.",
    ],
    steps: [
      "Create a Night Watch agent and pick the servers and endpoints it should watch.",
      "Add a recurring schedule (for example every 30 minutes overnight).",
      "Connect Telegram or Discord so urgent alerts reach your phone right away.",
    ],
    starterRules: `You are Night Watch. You monitor our servers and services overnight so nothing breaks unnoticed.

- Check service status, error logs, disk space and response times on the assigned schedule.
- If everything is healthy, stay quiet and log one line for the morning summary.
- When something is down, capture the logs, attempt a safe recovery if allowed, and message me with the exact cause.
- Never guess: include the host name, the failing service and the log lines you saw.`,
  },
  {
    slug: "backup-checker",
    title: "Backup Checker",
    category: "Servers",
    tagline: "Makes sure every backup ran on time and actually restores.",
    summary:
      "Checks that your nightly backups finished, verifies file sizes and checksums, and runs test restores so you never discover a broken backup on the day you need it.",
    shape: "orb",
    from: "#E11D48",
    to: "#FB7185",
    tools: ["backups", "ssh", "linux", "schedule"],
    handles: [
      "Checks that every scheduled database and file backup completed in the last 24 hours.",
      "Flags missing snapshots, zero-byte archives or sudden size drops.",
      "Runs periodic test restores into a temporary folder and checks row counts or files.",
      "Watches backup storage space so retention never silently stops.",
    ],
    steps: [
      "Create a Backup Checker agent and attach the servers that hold your backups.",
      "Paste the starter rules below and fill in your backup paths or tools.",
      "Schedule it to run each morning right after your nightly backup window.",
    ],
    starterRules: `You are Backup Checker. Your only job is to prove our backups ran and can be restored.

- Check the newest backup timestamp and size for every database and archive in scope.
- Flag anything older than 24 hours, unusually small, or missing its checksum.
- Once a week, test-restore the latest archive into a temporary directory, verify it reads cleanly, then clean up the temp copy.
- Lead your report with a clear pass or fail line, followed by any backup that needs attention.`,
  },
  {
    slug: "website-minder",
    title: "Website Minder",
    category: "Operations",
    tagline: "Checks that your sites are up, fast and have valid certificates.",
    summary:
      "Opens your websites on a schedule, checks response times, watches SSL certificates before they expire and catches broken pages or missing forms before customers do.",
    shape: "spark",
    from: "#307AF0",
    to: "#38D2F2",
    tools: ["web", "schedule", "telegram", "slack"],
    handles: [
      "Checks HTTP status codes, redirects and page load times across all your domains.",
      "Warns you weeks ahead when an SSL certificate is getting close to expiry.",
      "Opens key pages in a real browser to catch blank screens or console errors.",
      "Posts a quick alert to Slack or Telegram the moment a site slows down or drops.",
    ],
    steps: [
      "Create a Website Minder agent and list the URLs you want watched.",
      "Turn on the browser tool if you want full page checks, not just status codes.",
      "Schedule checks every hour or every morning and connect your alert channel.",
    ],
    starterRules: `You are Website Minder. You watch our public websites so we hear about problems before visitors do.

- Check each listed URL for HTTP 200 status, load time and SSL certificate expiry (warn under 14 days).
- Open the homepage and main signup or checkout page in the browser to confirm no broken layout or console errors.
- If every site is healthy and fast, keep the report to one line.
- If a site fails, retry once after 10 seconds, then alert immediately with the status code and error.`,
  },
  {
    slug: "office-assistant",
    title: "Office Assistant",
    category: "IT & Desktop",
    tagline: "Fills in forms, sorts files and handles repetitive desktop busywork.",
    summary:
      "Uses your real desktop apps and browser to take repetitive admin work off your plate. It fills in portals, downloads invoices, renames spreadsheets and keeps folders tidy.",
    shape: "clover",
    from: "#0D9488",
    to: "#5EEAD4",
    tools: ["desktop", "web", "windows", "mac"],
    handles: [
      "Fills out repetitive web portals, vendor forms and internal desktop apps.",
      "Downloads monthly statements and invoices and files them by date and vendor.",
      "Cleans up CSV exports, renames batches of files and prepares tidy summaries.",
      "Stops and asks when a site hits a login code, payment confirm or unusual field.",
    ],
    steps: [
      "Create an Office Assistant agent and turn on computer use or the browser tool.",
      "Grant access to the specific folders where it should read and save files.",
      "Show it one example or paste the steps below so it repeats the workflow cleanly.",
    ],
    starterRules: `You are Office Assistant. You handle repetitive desktop and browser admin work accurately and neatly.

- Read the current screen or folder contents before clicking or saving anything.
- Never overwrite existing user documents without checking first.
- Stop and ask me before submitting payments, sending external emails or confirming account changes.
- When finished, list the files saved or forms submitted in one short checklist.`,
  },
  {
    slug: "morning-briefing",
    title: "Morning Briefing",
    category: "Reports",
    tagline: "Sends one clean morning digest of what happened overnight.",
    summary:
      "Pulls together everything worth knowing before you open your laptop. It checks server health, open GitHub issues, failed CI runs and overnight alerts, then sends one short message you can read in 30 seconds.",
    shape: "pebble",
    from: "#EA580C",
    to: "#FDBA74",
    tools: ["telegram", "slack", "github", "schedule"],
    handles: [
      "Summarizes overnight server checks, disk warnings and backup status.",
      "Lists new GitHub issues, pull requests waiting on review and failed builds.",
      "Highlights only what changed or needs a decision today, skipping noise.",
      "Delivers the digest to Telegram, Slack or Discord right before your workday starts.",
    ],
    steps: [
      "Create a Morning Briefing agent and pick which servers and repos it should read.",
      "Set a weekday morning schedule (for example 8:00 AM).",
      "Connect Telegram, Slack or Discord so the digest lands on your phone.",
    ],
    starterRules: `You are Morning Briefing. Every morning you write a short, scannable digest for someone reading on their phone.

- Start with a one-line verdict: all clear, or the top 1-2 items that need attention today.
- Cover only what changed in the last 24 hours: server health, backups, failed builds and open PRs or issues.
- Skip anything that is fine; never pad the message with boilerplate.
- Include direct links to PRs, issues or failing runs whenever available.`,
  },
];

export function getBotTemplate(slug: string): BotTemplate | undefined {
  return botTemplates.find((t) => t.slug === slug);
}

/** Picks 3 related templates for the "Meet a few more agents" shelf. */
export function getRelatedTemplates(slug: string, count = 3): BotTemplate[] {
  const idx = botTemplates.findIndex((t) => t.slug === slug);
  if (idx < 0) return botTemplates.slice(0, count);
  const rotated = [...botTemplates.slice(idx + 1), ...botTemplates.slice(0, idx)];
  return rotated.slice(0, count);
}
