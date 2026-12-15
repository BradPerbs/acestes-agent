import { hostedAlternatives } from "./alternatives-hosted";
import { ALTERNATIVE_METRICS } from "./alternatives-metrics";
import { otherAlternatives } from "./alternatives-other";
import type { AlternativeItem } from "./alternatives-types";

export {
  ACESTES_GLANCE,
  ACESTES_MATRIX,
  ALTERNATIVE_CATEGORIES,
  ALTERNATIVES_UPDATED,
  ALTERNATIVES_UPDATED_ISO,
  CAPABILITY_LABELS,
  type AlternativeCategory,
  type AlternativeFaq,
  type AlternativeItem,
  type AlternativeSource,
  type AlternativeSummary,
  type CapabilityStatus,
  type ComparisonRow,
  type CompetitorCapabilities,
  type PriceCompareData,
} from "./alternatives-types";

const bySlug = new Map<string, AlternativeItem>(
  [...hostedAlternatives, ...otherAlternatives].map((base) => {
    const metrics = ALTERNATIVE_METRICS[base.slug];
    if (!metrics) throw new Error(`Missing metrics for alternative: ${base.slug}`);
    return [base.slug, { ...base, ...metrics }];
  }),
);

const ORDER = [
  "dots",
  "muse",
  "grok-bot",
  "claude-duet",
  "claude-cowork",
  "manus",
  "openclaw",
  "hermes",
  "rakazo",
  "devin",
  "perplexity-teammates",
  "paperclip",
  "lindy",
  "viktor",
  "hark",
  "instinct",
  "poke",
  "town",
  "pally",
] as const;

export const alternatives: AlternativeItem[] = ORDER.map((slug) => {
  const found = bySlug.get(slug);
  if (!found) throw new Error(`Missing alternative entry: ${slug}`);
  return found;
});

export function alternativeHref(slug: string): string {
  return `/${slug}-alternative`;
}

export function getAlternativeBySlug(slug: string): AlternativeItem | undefined {
  return bySlug.get(slug);
}

export function getRelatedAlternatives(item: AlternativeItem, count = 6): AlternativeItem[] {
  const picked: AlternativeItem[] = [];
  for (const slug of item.related) {
    const match = bySlug.get(slug);
    if (match && match.slug !== item.slug) picked.push(match);
    if (picked.length >= count) break;
  }
  if (picked.length < count) {
    for (const candidate of alternatives) {
      if (candidate.slug === item.slug || picked.some((p) => p.slug === candidate.slug)) continue;
      picked.push(candidate);
      if (picked.length >= count) break;
    }
  }
  return picked;
}
