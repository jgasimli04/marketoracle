/**
 * Plain-English wording for the analysis report, shared by the scoring engine
 * (server) and the report UI (client). Keep it free of server-only imports.
 */

import type { ComprehensiveAnalysis } from "~/services/analyze.server";

// ================================================
// SCORE EXPLANATIONS
// ================================================

/** One line of a score's arithmetic, e.g. { label: "22 sellers", points: -40 }. */
export interface ScorePart {
  label: string;
  points: number;
}

/** How a 0-100 score was reached: start at `base`, add each part, clamp to 0-100. */
export interface ScoreExplanation {
  base: number;
  /** Names the starting point, e.g. "Neutral". Omitted when base is 0. */
  baseLabel?: string;
  parts: ScorePart[];
}

/** Rounds to one decimal so weighted parts (e.g. 21.35) stay readable. */
export const pts = (n: number) => Math.round(n * 10) / 10;

/**
 * What the browser gets instead of ScoreExplanation: which inputs pushed a score
 * up or down, without points, weights or starting values. The arithmetic stays
 * on the server (see app/services/redact.server.ts).
 */
export type Impact = "strong-positive" | "positive" | "neutral" | "negative" | "strong-negative";

export interface ScoreFactor {
  label: string;
  impact: Impact;
}

export type ScoreKey = "overall" | "opportunity" | "demand" | "competitionEase" | "priceHealth";
export type ScoreFactors = Record<ScoreKey, ScoreFactor[]>;

// ================================================
// LABELS
// ================================================

/** Price dispersion (std dev / mean) as words. Thresholds match the price-health score. */
export function priceRange(dispersion: number): { label: string; hint: string } {
  if (dispersion > 0.5) return { label: "Very wide", hint: "Plenty of room for a premium price" };
  if (dispersion > 0.3) return { label: "Wide", hint: "Room for a premium price" };
  if (dispersion > 0.15) return { label: "Moderate", hint: "Some room to price above average" };
  return { label: "Tight", hint: "Buyers compare on price; risk of a price war" };
}

/** Average reviews on the top 5 products, as words. Thresholds match the competition score. */
export function reviewHurdle(reviews: number): string {
  if (reviews > 500) return "Very high";
  if (reviews > 200) return "High";
  if (reviews > 50) return "Moderate";
  return "Low";
}

// ================================================
// VERDICT SUMMARY
// ================================================

type Analysis = ComprehensiveAnalysis;

const MARKETPLACE_NAMES: Record<string, string> = {
  amazon: "Amazon",
  ebay: "eBay",
  walmart: "Walmart",
  target: "Target",
  aliexpress: "AliExpress",
  etsy: "Etsy",
  wayfair: "Wayfair",
  costco: "Costco",
  bestbuy: "Best Buy",
};

function marketplaceName(source: string): string {
  const key = Object.keys(MARKETPLACE_NAMES).find((k) => source.toLowerCase().replace(/\s/g, "").includes(k));
  return key ? MARKETPLACE_NAMES[key] : source;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * One sentence that answers "should I stock this?", e.g.
 * "WAIT: demand is solid but Amazon holds 62% of listings. Test at $24 before stocking."
 * Built from the saved report, so it also works for reports saved before it existed.
 */
export function verdictSummary(a: Analysis): string {
  const { nicheAnalysis: n, recommendations: r, sentimentAnalysis: s, regulatoryAlerts: alerts } = a;
  const { competition: c, pricing: p, labels } = n;
  const articles = s.distribution.positive + s.distribution.neutral + s.distribution.negative;

  const pros: string[] = [];
  if (labels.demandLevel === "HIGH") pros.push("demand is solid");
  if (labels.competitionLevel === "LOW") pros.push("competition is light");
  if (labels.priceHealthLevel === "HEALTHY") pros.push("prices leave room for margin");
  if (articles > 0 && s.score > 0.3) pros.push("news coverage is positive");

  // Most serious first.
  const cons: string[] = [];
  if (c.bigPlayerPresence.length > 0 && c.marketplaceDominance >= 40) {
    const names = [...new Set(c.bigPlayerPresence.map(marketplaceName))];
    const who = names.length === 1 ? names[0] : names.length === 2 ? names.join(" and ") : "Big marketplaces";
    cons.push(`${who} ${names.length === 1 ? "holds" : "hold"} ${c.marketplaceDominance}% of listings`);
  }
  if (alerts.alertCount > 0) {
    cons.push(`${alerts.alertCount} trade alert${alerts.alertCount === 1 ? " is" : "s are"} active`);
  }
  if (c.top3Concentration > 70) cons.push(`3 sellers hold ${c.top3Concentration}% of listings`);
  if (c.reviewBarrier > 300) cons.push(`top products average ${fmt(c.reviewBarrier)} reviews`);
  if (labels.demandLevel === "LOW") cons.push("demand is thin");
  if (p.priceDispersion < 0.15 && p.avg > 0) cons.push("prices are tightly packed");
  if (articles > 0 && s.score < -0.3) cons.push("news coverage is negative");
  if (cons.length === 0 && (labels.competitionLevel === "HIGH" || labels.competitionLevel === "EXTREME")) {
    cons.push("competition is heavy");
  }

  let body: string;
  if (r.action === "AVOID") {
    body = cons.length ? cons.slice(0, 2).join(" and ") : "the risks outweigh the opportunity";
  } else if (pros.length && cons.length) {
    body = `${pros[0]} but ${cons[0]}`;
  } else if (pros.length) {
    body = pros.slice(0, 2).join(" and ");
  } else if (cons.length) {
    body = cons[0];
  } else {
    body = "the signals are mixed";
  }

  const price = p.suggestedEntry > 0 ? `${p.currency}${p.suggestedEntry}` : null;
  const alternative = n.opportunities?.underservedNiches?.[0];
  const step =
    r.action === "ENTER"
      ? price
        ? `Launch at ${price}.`
        : "Test 2-3 suppliers before a full order."
      : r.action === "WAIT"
        ? price
          ? `Test at ${price} before stocking.`
          : "Run a small test before stocking."
        : alternative
          ? `Look at “${alternative}” instead.`
          : "Look for a less crowded niche.";

  return `${r.action}: ${body}. ${step}`;
}

// ================================================
// DATA CONFIDENCE
// ================================================

export interface DataConfidence {
  level: "High" | "Medium" | "Low";
  listings: number;
  articles: number;
  historyDays: number;
}

export function dataConfidence(a: Analysis): DataConfidence {
  const listings = a.nicheAnalysis.competition.totalSellers;
  const articles = a.meta.dataQuality.newsArticles;
  const historyDays = a.meta.dataQuality.historicalDays;
  const level = listings >= 20 && articles >= 3 && historyDays >= 7 ? "High" : listings >= 10 ? "Medium" : "Low";
  return { level, listings, articles, historyDays };
}

/** "Based on 38 listings, 4 news articles, 0 days of history." */
export function dataConfidenceSentence({ listings, articles, historyDays }: DataConfidence): string {
  const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;
  return `Based on ${plural(listings, "listing", "listings")}, ${plural(articles, "news article", "news articles")}, ${plural(historyDays, "day", "days")} of history.`;
}

/** Days of daily snapshots a price forecast needs. */
export const FORECAST_MIN_DAYS = 7;

// ================================================
// SOURCES
// ================================================

export type SourceKey = "shopping" | "search" | "news" | "alerts";

/** Whether a data source answered for this run, and when it was checked. */
export interface SourceCheck {
  ok: boolean;
  /** ISO timestamp of when the source answered (or gave up). */
  checkedAt: string;
}

export type SourceChecks = Record<SourceKey, SourceCheck>;

/** Who supplies each source, for "Prices via Google Shopping" lines. */
export const SOURCE_INFO: Record<SourceKey, { what: string; via: string }> = {
  shopping: { what: "Prices", via: "Google Shopping" },
  search: { what: "Search demand", via: "Google Search" },
  news: { what: "News", via: "News publishers" },
  alerts: { what: "Trade alerts", via: "Trade and tariff news" },
};

/**
 * Per-source checks for a report. Reports saved before checks were recorded
 * count every source as answered at the time of analysis.
 */
export function reportSources(meta: Analysis["meta"]): SourceChecks {
  const fallback = { ok: true, checkedAt: meta.analyzedAt };
  const s = meta.sources;
  return {
    shopping: s?.shopping ?? fallback,
    search: s?.search ?? fallback,
    news: s?.news ?? fallback,
    alerts: s?.alerts ?? fallback,
  };
}

/**
 * What a missing source means for the verdict, one sentence per source, e.g.
 * "News unavailable right now; verdict based on prices and demand only."
 */
export function missingSourceNotices(s: SourceChecks): string[] {
  const notes: string[] = [];
  if (!s.shopping.ok) {
    notes.push("Google Shopping prices unavailable right now; verdict based on search demand and news only.");
  }
  if (!s.search.ok) {
    notes.push("Google Search unavailable right now; demand reads lower than it is, so treat the verdict with care.");
  }
  if (!s.news.ok) {
    notes.push(
      s.shopping.ok && s.search.ok
        ? "News unavailable right now; verdict based on prices and demand only."
        : "News unavailable right now; sentiment isn’t part of this verdict.",
    );
  }
  if (!s.alerts.ok) {
    notes.push("Trade alerts unavailable right now; tariffs and regulatory news aren’t part of this verdict.");
  }
  return notes;
}

/** The standing caveat shown next to every verdict and forecast. */
export const DISCLAIMER = "Signals, not guarantees.";
