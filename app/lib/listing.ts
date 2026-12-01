/**
 * Text built from a report for use outside the app: the listing brief merchants
 * copy, the FAQ written into a Shopify product, and the CSV export.
 * Shared by server and client, so it must stay free of server-only imports.
 */

import type { ComprehensiveAnalysis } from "~/services/analyze.server";
import { countryLabel } from "./markets";
import { verdictSummary } from "./report";

type Analysis = ComprehensiveAnalysis;

type Niche = Analysis["nicheAnalysis"];

/**
 * The copyable pieces of a report's listing kit. Content angles leave out lines
 * that only repeat a buyer question. Fields default to [] for older saved reports.
 */
export function listingKit(n: Niche) {
  const buyerQuestions = n.demand.buyerQuestions.map((q) => q.question);
  const asked = new Set(buyerQuestions.map((q) => q.toLowerCase()));
  const angles = [...(n.opportunities?.contentAngles ?? []), ...(n.opportunities?.nicheAngles ?? [])].filter(
    (x) => !asked.has(x.toLowerCase()),
  );
  return {
    adHooks: n.opportunities?.adCopyHooks ?? [],
    buyerQuestions,
    contentAngles: [...new Set(angles)],
  };
}

const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/**
 * A plain-text brief for a copywriter, a supplier or an AI writing tool.
 * Pass the full report once it's ready to include the verdict line.
 */
export function listingBrief(n: Niche, report?: Analysis): string {
  const p = n.pricing;
  const kit = listingKit(n);
  const sections: string[] = [`Listing brief: ${n.meta.keyword} (${countryLabel(n.meta.country)})`];
  if (report) sections.push(`Verdict: ${verdictSummary(report)}`);
  if (p.avg > 0) {
    sections.push(
      `Pricing: suggested entry ${p.currency}${p.suggestedEntry}. Competitors list at ${p.currency}${p.min}–${p.currency}${p.max}, average ${p.currency}${p.avg}.`,
    );
  }
  if (kit.adHooks.length) sections.push(`Ad hooks\n${list(kit.adHooks)}`);
  if (kit.buyerQuestions.length) {
    sections.push(`Buyer questions (answer these in the listing)\n${list(kit.buyerQuestions)}`);
  }
  if (kit.contentAngles.length) sections.push(`Content angles\n${list(kit.contentAngles)}`);
  const keywords = n.demand.relatedKeywords.slice(0, 10);
  if (keywords.length) sections.push(`Keywords to work in: ${keywords.join(", ")}`);
  sections.push(`Source: MarketOracle report, ${n.meta.analyzedAt.slice(0, 10)}`);
  return sections.join("\n\n");
}

// ================================================
// FAQ FOR SHOPIFY PRODUCTS
// ================================================

/** Marks the block this app writes into a description, so writing again replaces it. */
export const FAQ_CLASS = "market-oracle-faq";
export const FAQ_ANSWER_PLACEHOLDER = "Add your answer here.";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** An FAQ section for a product description. Answers are placeholders for the merchant to write. */
export function faqHtml(questions: string[]): string {
  const items = questions
    .map((q) => `<h3>${escapeHtml(q)}</h3>\n<p>${FAQ_ANSWER_PLACEHOLDER}</p>`)
    .join("\n");
  return `<div class="${FAQ_CLASS}">\n<h2>Frequently asked questions</h2>\n${items}\n</div>`;
}

/** Same FAQ as plain text, for a multi-line text metafield. */
export function faqText(questions: string[]): string {
  return questions.map((q) => `Q: ${q}\nA: ${FAQ_ANSWER_PLACEHOLDER}`).join("\n\n");
}

/** Puts the FAQ into a description, replacing one this app wrote before. */
export function withFaq(descriptionHtml: string, questions: string[]): string {
  const block = faqHtml(questions);
  const existing = new RegExp(`<div class="${FAQ_CLASS}">[\\s\\S]*?</div>`);
  if (existing.test(descriptionHtml)) return descriptionHtml.replace(existing, block);
  return descriptionHtml.trim() ? `${descriptionHtml}\n${block}` : block;
}

// ================================================
// CSV
// ================================================

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote everything; neutralise leading formula characters so spreadsheets don't execute them.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** The report as section,metric,value,detail rows: one file that opens cleanly in any spreadsheet. */
export function reportCsv(a: Analysis): string {
  const { meta, nicheAnalysis: n, recommendations: r, sentimentAnalysis: s, predictions: f } = a;
  const rows: unknown[][] = [["Section", "Metric", "Value", "Detail"]];
  const add = (section: string, metric: string, value: unknown, detail: unknown = "") =>
    rows.push([section, metric, value, detail]);

  add("Report", "Keyword", meta.keyword);
  add("Report", "Market", countryLabel(meta.country));
  add("Report", "Analyzed at", meta.analyzedAt);
  add("Verdict", "Action", r.action, verdictSummary(a));
  add("Verdict", "Risk level", r.riskLevel);
  for (const [k, v] of Object.entries(n.scores)) add("Scores", k, v);
  const p = n.pricing;
  add("Pricing", "Currency", p.currency);
  add("Pricing", "Min", p.min);
  add("Pricing", "Max", p.max);
  add("Pricing", "Average", p.avg);
  add("Pricing", "Median", p.median);
  add("Pricing", "Suggested entry", p.suggestedEntry);
  add("Pricing", "Listings under 25", p.distribution.under25);
  add("Pricing", "Listings 25-50", p.distribution.tier25to50);
  add("Pricing", "Listings 50-100", p.distribution.tier50to100);
  add("Pricing", "Listings over 100", p.distribution.over100);
  const c = n.competition;
  add("Competition", "Listings", c.totalSellers);
  add("Competition", "Unique sellers", c.uniqueSellers);
  add("Competition", "On big marketplaces (%)", c.marketplaceDominance);
  add("Competition", "Top 3 share (%)", c.top3Concentration);
  add("Competition", "Review barrier", c.reviewBarrier);
  for (const t of c.topSellers) add("Top sellers", t.name, t.count, `${t.share}% of listings`);
  add("Sentiment", "Score", s.score);
  add("Sentiment", "Trend", s.trend);
  add("Forecast", "7-day price", f.predictedPrice7d ?? "", f.priceChangePercent != null ? `${f.priceChangePercent}%` : "");
  for (const q of n.demand.buyerQuestions) add("Buyer questions", "Question", q.question, q.snippet ?? "");
  const kit = listingKit(n);
  for (const h of kit.adHooks) add("Ad hooks", "Hook", h);
  for (const h of kit.contentAngles) add("Content angles", "Angle", h);
  for (const k of n.demand.relatedKeywords) add("Related keywords", "Keyword", k);
  for (const t of n.topProducts) {
    add("Top products", t.title, t.price, [t.source, t.rating ? `${t.rating}/5` : "", t.reviews ? `${t.reviews} reviews` : "", t.link ?? ""].filter(Boolean).join(" · "));
  }
  for (const w of r.warnings) add("Risks", "Warning", w);
  for (const o of r.opportunities) add("Opportunities", "Opportunity", o);
  r.nextSteps.forEach((st, i) => add("Next steps", `Step ${i + 1}`, st));

  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

/** A safe file name stem from a keyword, e.g. "yoga-mat-us". */
export function reportFileStem(a: Analysis): string {
  const slug = a.meta.keyword.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
  return `marketoracle-${slug}-${a.meta.country.toLowerCase()}`;
}
