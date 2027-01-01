const repo = "https://github.com/BradPerbs/acestes-agent";

export const site = {
  name: "Acestes Agent",
  shortName: "Acestes",
  tagline: "Your personal AI bots. Always working for you.",
  title: "Acestes | Open Source AI Agents & Grok Bot for Desktop and Cloud",
  description:
    "Run Grok, Claude, Codex, Gemini or local models across your desktop apps, servers, and cloud computers. Free open source Desktop app and 24/7 Acestes Cloud.",
  version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "3.4.0",
  released: typeof __APP_RELEASED__ !== "undefined" ? __APP_RELEASED__ : "2026-12-04",
  stars: typeof __GITHUB_STARS__ !== "undefined" ? __GITHUB_STARS__ : null,
  cloud: "https://cloud.tryacestes.com",
  x: "https://x.com/acestesAI",
  repo,
  releases: `${repo}/releases`,
  latest: `${repo}/releases/latest`,
  issues: `${repo}/issues`,
  roadmap: `${repo}/blob/main/ROADMAP.md`,
  license: `${repo}/blob/main/LICENSE`,
  notices: `${repo}/blob/main/THIRD-PARTY-NOTICES.md`,
  feed: `${repo}/releases.atom`,
  succession: "mailto:bradperbs@gmail.com?subject=Acestes%20Succession",
  cloudterm: "https://github.com/BradPerbs/cloudterm",
  spaceyard: "https://spaceyard.dev/",
} as const;

export const siteUrl =
  typeof __SITE_URL__ !== "undefined" ? __SITE_URL__ : "https://tryacestes.com";

export type OS = "windows" | "mac" | "linux";

export type Build = {
  os: OS;
  system: string;
  detail: string;
  file: string;
};

export const builds: Build[] = [
  { os: "windows", system: "Windows", detail: "Installer", file: "AcestesAgent-Setup-x64.exe" },
  { os: "windows", system: "Windows", detail: "Portable", file: "AcestesAgent-x64.exe" },
  { os: "mac", system: "macOS", detail: "Apple silicon", file: "AcestesAgent-arm64.dmg" },
  { os: "mac", system: "macOS", detail: "Intel", file: "AcestesAgent-x64.dmg" },
  { os: "linux", system: "Linux", detail: "AppImage", file: "AcestesAgent-x86_64.AppImage" },
];

export const downloadUrl = (file: string) => `${repo}/releases/latest/download/${file}`;

/** The build we offer first for each system. */
export const primaryBuild: Record<OS, Build> = {
  windows: builds[0],
  mac: builds[2],
  linux: builds[4],
};

export const osLabel: Record<OS, string> = {
  windows: "Windows",
  mac: "macOS",
  linux: "Linux",
};
