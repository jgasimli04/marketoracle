/**
 * Strips the scoring engine's internals from a report before it reaches a browser.
 *
 * Every report path that ends in a page (the live analysis stream, History,
 * shared /r/:token links) goes through here. What leaves the server:
 *   - scores, verdict, risk level and all market inputs (prices, sellers, questions…)
 *   - `factors`: each input with a direction ("strong drag", "boost"), no numbers
 * What stays on the server:
 *   - `explain` (points, weights, starting values), `recommendations.riskScore`,
 *     `meta.creditsUsed`
 *
 * Saved reports keep the full data in the database; this runs on the way out, so
 * reports saved before it existed are redacted too.
 */

import type { ComprehensiveAnalysis } from "./analyze.server";
import type { NicheAnalysis } from "./nicheAnalysis.server";
import type { Impact, ScoreExplanation, ScoreFactor, ScoreFactors } from "~/lib/report";

/** Direction of one additive part, bucketed so the exact points can't be read back. */
function impactOfPoints(points: number): Impact {
  if (points >= 15) return "strong-positive";
  if (points > 0) return "positive";
  if (points === 0) return "neutral";
  if (points > -15) return "negative";
  return "strong-negative";
}

/** Direction of a 0-100 sub-score feeding a combined score. */
function impactOfScore(score: number): Impact {
  if (score >= 75) return "strong-positive";
  if (score >= 60) return "positive";
  if (score >= 40) return "neutral";
  if (score >= 25) return "negative";
  return "strong-negative";
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Scores built by adding and subtracting points (demand, competition, price health). */
function additive(e: ScoreExplanation): ScoreFactor[] {
  return e.parts.map((p) => ({
    // Older reports labelled the combined-signal part "Bonus: …".
    label: capitalise(p.label.replace(/^bonus:\s*/i, "")),
    impact: impactOfPoints(p.points),
  }));
}

/** Weighted blends (overall, opportunity): labels like "Demand 62 × 35%" lose the weight. */
function weighted(e: ScoreExplanation): ScoreFactor[] {
  return e.parts.map((p) => {
    const score = Number(/(\d+(?:\.\d+)?)\s*×/.exec(p.label)?.[1]);
    return {
      label: p.label.replace(/\s*×\s*\d+(?:\.\d+)?%/, "").trim(),
      impact: Number.isFinite(score) ? impactOfScore(score) : "neutral",
    };
  });
}

export function redactNiche(n: NicheAnalysis): NicheAnalysis {
  const { explain } = n;
  const out: NicheAnalysis = { ...n, meta: { ...n.meta } };
  delete out.explain;
  delete out.factors;
  delete out.meta.creditsUsed;
  if (explain) {
    const factors: ScoreFactors = {
      overall: weighted(explain.overall),
      opportunity: weighted(explain.opportunity),
      demand: additive(explain.demand),
      competitionEase: additive(explain.competitionEase),
      priceHealth: additive(explain.priceHealth),
    };
    out.factors = factors;
  }
  return out;
}

export function redactAnalysis(a: ComprehensiveAnalysis): ComprehensiveAnalysis {
  const recommendations = { ...a.recommendations };
  delete recommendations.riskScore;
  // Older reports name the supplier in this key; send the neutral name only.
  const { serperDataPoints, ...dataQuality } = a.meta.dataQuality;
  dataQuality.marketDataPoints ??= serperDataPoints ?? 0;
  return {
    ...a,
    meta: { ...a.meta, dataQuality },
    nicheAnalysis: redactNiche(a.nicheAnalysis),
    recommendations,
  };
}
