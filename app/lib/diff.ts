/**
 * "What changed since the last run" for a keyword + market. Shared by the
 * Analyze page (after a re-run), saved reports and History. Client-safe.
 */

import type { ComprehensiveAnalysis } from "~/services/analyze.server";

type Verdict = ComprehensiveAnalysis["recommendations"]["action"];
type Risk = ComprehensiveAnalysis["recommendations"]["riskLevel"];

/** The handful of numbers a diff needs, small enough to send with a run. */
export interface RunSnapshot {
  createdAt: string;
  action: Verdict;
  riskLevel: Risk;
  overallScore: number;
  avgPrice: number | null;
  currency: string | null;
  sellers: number | null;
  demand: number | null;
  sentiment: number | null;
}

export function snapshotOf(a: ComprehensiveAnalysis, createdAt: string): RunSnapshot {
  const n = a.nicheAnalysis;
  return {
    createdAt,
    action: a.recommendations.action,
    riskLevel: a.recommendations.riskLevel,
    overallScore: n.scores.overall,
    avgPrice: n.pricing?.avg || null,
    currency: n.pricing?.currency || null,
    sellers: n.competition?.uniqueSellers ?? null,
    demand: n.scores.demand ?? null,
    sentiment: a.sentimentAnalysis?.score ?? null,
  };
}

/** Whether a change is good news for someone thinking of stocking the product. */
export type Tone = "good" | "bad" | "neutral";

export interface DiffItem {
  key: "verdict" | "score" | "price" | "sellers" | "demand" | "risk" | "sentiment";
  /** Short phrase, e.g. "avg price −8%" or "3 new sellers". */
  text: string;
  tone: Tone;
}

export interface RunDiff {
  since: string;
  items: DiffItem[];
  /** One line, e.g. "Since 14 Nov: avg price −8%, 3 new sellers, verdict Wait → Enter". */
  sentence: string;
}

const VERDICT_LABEL: Record<Verdict, string> = { ENTER: "Enter", WAIT: "Wait", AVOID: "Avoid" };
const VERDICT_RANK: Record<Verdict, number> = { AVOID: 0, WAIT: 1, ENTER: 2 };
const RISK_RANK: Record<Risk, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

const MINUS = "−";
const signed = (n: number, suffix = "") => `${n > 0 ? "+" : n < 0 ? MINUS : "±"}${Math.abs(n)}${suffix}`;

const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
export const sinceLabel = (iso: string) => shortDate.format(new Date(iso));

/** Changes from `prev` to `curr`, most important first. Unchanged measures are left out. */
export function diffRuns(prev: RunSnapshot, curr: RunSnapshot): RunDiff {
  const items: DiffItem[] = [];

  if (prev.avgPrice && curr.avgPrice && prev.currency === curr.currency) {
    const pct = Math.round(((curr.avgPrice - prev.avgPrice) / prev.avgPrice) * 100);
    // Higher prices mean more margin room; neutral below ±1%.
    if (pct !== 0) items.push({ key: "price", text: `avg price ${signed(pct, "%")}`, tone: pct > 0 ? "good" : "bad" });
  }

  if (prev.sellers != null && curr.sellers != null && prev.sellers !== curr.sellers) {
    const d = curr.sellers - prev.sellers;
    const n = Math.abs(d);
    items.push({
      key: "sellers",
      text: d > 0 ? `${n} new ${n === 1 ? "seller" : "sellers"}` : `${n} fewer ${n === 1 ? "seller" : "sellers"}`,
      tone: d > 0 ? "bad" : "good",
    });
  }

  const scoreD = Math.round(curr.overallScore) - Math.round(prev.overallScore);
  if (scoreD !== 0) items.push({ key: "score", text: `score ${signed(scoreD)}`, tone: scoreD > 0 ? "good" : "bad" });

  if (prev.demand != null && curr.demand != null) {
    const d = Math.round(curr.demand) - Math.round(prev.demand);
    if (Math.abs(d) >= 5) items.push({ key: "demand", text: `demand ${signed(d)}`, tone: d > 0 ? "good" : "bad" });
  }

  if (prev.sentiment != null && curr.sentiment != null) {
    const d = Math.round((curr.sentiment - prev.sentiment) * 100);
    if (Math.abs(d) >= 10) items.push({ key: "sentiment", text: `news sentiment ${signed(d)}`, tone: d > 0 ? "good" : "bad" });
  }

  if (prev.riskLevel !== curr.riskLevel) {
    items.push({
      key: "risk",
      text: `risk ${title(prev.riskLevel)} → ${title(curr.riskLevel)}`,
      tone: RISK_RANK[curr.riskLevel] < RISK_RANK[prev.riskLevel] ? "good" : "bad",
    });
  }

  if (prev.action !== curr.action) {
    // Verdict last: it reads as the conclusion of the sentence.
    items.push({
      key: "verdict",
      text: `verdict ${VERDICT_LABEL[prev.action]} → ${VERDICT_LABEL[curr.action]}`,
      tone: VERDICT_RANK[curr.action] > VERDICT_RANK[prev.action] ? "good" : "bad",
    });
  }

  const since = sinceLabel(prev.createdAt);
  const sentence = items.length
    ? `Since ${since}: ${items.map((i) => i.text).join(", ")}`
    : `No meaningful change since ${since}`;
  return { since: prev.createdAt, items, sentence };
}
