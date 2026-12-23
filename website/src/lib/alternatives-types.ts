import type { BrandName } from "./brand-paths";

export type AlternativeCategory = "Hosted agents" | "Open source" | "Work and coding";

export type CapabilityStatus = "yes" | "partial" | "no";

export type PriceCompareData = {
  /** Monthly USD price of the comparable paid tier (0 for self-hosted free, null if unlisted). */
  competitorMonthly: number | null;
  /** Short headline price label shown on the comparison bar. */
  competitorPriceLabel: string;
  /** Short tier description shown under the competitor bar. */
  competitorTierNote: string;
  /** True when the competitor's price includes AI usage; false when you pay AI separately. */
  competitorIncludesAi: boolean;
  /** One-line plain-English takeaway comparing total cost with Acestes. */
  takeaway: string;
};

export type CompetitorCapabilities = {
  freeDesktopApp: CapabilityStatus;
  realScreenControl: CapabilityStatus;
  liveCloudComputer: CapabilityStatus;
  bringYourOwnModels: CapabilityStatus;
  bundledFrontierAi: CapabilityStatus;
  sshAndServers: CapabilityStatus;
  chatChannels247: CapabilityStatus;
  publicSourceCode: CapabilityStatus;
};

export type ComparisonRow = {
  topic: string;
  acestes: string;
  competitor: string;
};

export type AlternativeFaq = {
  q: string;
  a: string;
};

export type AlternativeSource = {
  label: string;
  url: string;
};

export type AlternativeSummary = {
  license: string;
  runsLocally: string;
  bringYourOwnAi: string;
  startingPrice: string;
  computerUse: string;
};

export type AlternativeBaseItem = {
  /** URL segment before `-alternative`, e.g. `dots` -> `/dots-alternative`. */
  slug: string;
  /** Display name of the other product, e.g. `OpenAI Dots`. */
  name: string;
  /** Short name used in compact table headings, e.g. `Dots`. */
  shortName: string;
  /** Maker or organization name. */
  maker: string;
  category: AlternativeCategory;
  /** Optional known brand icon from `brandPaths`. */
  brandIcon?: BrandName;
  /** Accent tint for subtle highlights. */
  accent: string;
  /** Featured in the top row on /alternatives. */
  featured?: boolean;
  /** Meta title (SEO). */
  metaTitle: string;
  /** Meta description (SEO). */
  metaDescription: string;
  /** One-sentence description shown on directory cards. */
  cardSummary: string;
  /** 2-sentence lead paragraph under the H1 on the comparison page. */
  heroLead: string;
  /** Quick glance values for the competitor. */
  glance: {
    price: string;
    whereItRuns: string;
    models: string;
    sourceCode: string;
  };
  /** Matrix table summary on /alternatives. */
  matrix: AlternativeSummary;
  /** Honest bullets for choosing Acestes over this product. */
  chooseAcestes: string[];
  /** Honest bullets for choosing this product over Acestes. */
  chooseCompetitor: string[];
  /** Detailed side-by-side comparison table rows. */
  rows: ComparisonRow[];
  /** 3 tailored highlights explaining why people switch to Acestes from this tool. */
  whySwitch: {
    title: string;
    body: string;
  }[];
  /** Tailored FAQs (also rendered into FAQPage JSON-LD). */
  faqs: AlternativeFaq[];
  /** Verified primary documentation and announcement links. */
  sources: AlternativeSource[];
  /** Related comparison slugs to feature at the bottom. */
  related: string[];
};

export type AlternativeItem = AlternativeBaseItem & {
  priceCompare: PriceCompareData;
  capabilities: CompetitorCapabilities;
};

export const ALTERNATIVES_UPDATED = "December 15, 2026";
export const ALTERNATIVES_UPDATED_ISO = "2026-12-15";

export const ALTERNATIVE_CATEGORIES: AlternativeCategory[] = [
  "Hosted agents",
  "Open source",
  "Work and coding",
];

/** Baseline Acestes summary shown beside every competitor. */
export const ACESTES_GLANCE = {
  price: "$0 on desktop, $20/mo Cloud with $50 AI",
  whereItRuns: "Your own Windows, Mac or Linux PC, or an Acestes Cloud computer",
  models: "GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok, Codex or local",
  sourceCode: "Fair-code open source on GitHub",
} as const;

export const ACESTES_MATRIX: AlternativeSummary = {
  license: "Fair-code (GitHub)",
  runsLocally: "Yes (Windows, Mac, Linux)",
  bringYourOwnAi: "Yes, or $50-$250/mo in Cloud",
  startingPrice: "$0 Desktop, $20/mo Cloud",
  computerUse: "Real screen + Cloud computers",
};

export const CAPABILITY_LABELS: {
  key: keyof CompetitorCapabilities;
  label: string;
  detail: string;
}[] = [
  { key: "freeDesktopApp", label: "Free native desktop app", detail: "Windows, macOS and Linux installer at $0" },
  { key: "realScreenControl", label: "Controls real desktop apps", detail: "Clicks, types and reads apps on your screen" },
  { key: "liveCloudComputer", label: "Watchable Cloud computer", detail: "Persistent cloud machine you can watch or take over" },
  { key: "bringYourOwnModels", label: "Bring your own AI models", detail: "Use existing subscriptions, API keys or Ollama" },
  { key: "bundledFrontierAi", label: "Frontier AI bundled in Cloud", detail: "$50-$250/mo across GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon & Gemini Helium" },
  { key: "sshAndServers", label: "Built-in SSH and servers", detail: "Saved hosts, terminals, SFTP and multi-PC fleet" },
  { key: "chatChannels247", label: "24/7 messaging channels", detail: "Telegram, Discord, Slack and Matrix bots" },
  { key: "publicSourceCode", label: "Public source on GitHub", detail: "Inspectable code you can audit yourself" },
];
