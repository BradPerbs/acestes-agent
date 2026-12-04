const repo = "https://github.com/BradPerbs/acestes-agent";

export const site = {
  name: "Acestes Agent",
  shortName: "Acestes",
  tagline: "Every server. Every screen. One agent on guard.",
  title: "Acestes Agent | AI Agent for Servers, Computer Use & Cloud Desktops",
  description:
    "Acestes is an AI agent for security, IT operations, and computer use. Run it free on your desktop with your own AI accounts, or run 24/7 in Acestes Cloud with Spaceyard cloud desktops and bundled frontier models.",
  version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "3.4.0",
  released: typeof __APP_RELEASED__ !== "undefined" ? __APP_RELEASED__ : "2026-12-04",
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
