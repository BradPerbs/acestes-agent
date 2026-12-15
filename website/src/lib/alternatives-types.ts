import type { BrandName } from "./brand-paths";

export type AlternativeCategory = "Hosted agents" | "Open source" | "Work and coding";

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

export type AlternativeItem = {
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
  /** Accent tint for the subtle monogram badge when no brand icon exists. */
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
  /** Quick 4-card glance values for the competitor (paired with Acestes baseline). */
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

export const ALTERNATIVES_UPDATED = "December 15, 2026";
export const ALTERNATIVES_UPDATED_ISO = "2026-12-15";

export const ALTERNATIVE_CATEGORIES: AlternativeCategory[] = [
  "Hosted agents",
  "Open source",
  "Work and coding",
];

/** Baseline Acestes summary shown beside every competitor at a glance. */
export const ACESTES_GLANCE = {
  price: "Free on desktop, Cloud from $20/mo with AI included",
  whereItRuns: "Your own Windows, Mac or Linux PC, or an Acestes Cloud computer",
  models: "Grok, Claude, Codex, Gemini, OpenRouter or local models",
  sourceCode: "Fair-code open source on GitHub",
} as const;

export const ACESTES_MATRIX: AlternativeSummary = {
  license: "Fair-code (GitHub)",
  runsLocally: "Yes (Windows, Mac, Linux)",
  bringYourOwnAi: "Yes, or bundled in Cloud",
  startingPrice: "$0 Desktop, $20/mo Cloud",
  computerUse: "Real screen + Cloud computers",
};
