/**
 * Niche Analysis Scoring Engine
 * Author: Javad Gasimli
 */

import { priceRange, pts } from "~/lib/report";
import type { ScoreExplanation, ScoreFactors, ScorePart, SourceChecks } from "~/lib/report";
import { isBigPlayer } from "~/lib/marketplaces";

//types

interface SerperProduct {
  title: string;
  source: string;
  link: string;
  price?: string;
  rating?: number;
  ratingCount?: number;
  position: number;
}

interface SerperOrganic {
  title: string;
  link: string;
  snippet?: string;
  position: number;
}

interface SerperQuestion {
  question: string;
  snippet?: string;
}

interface SerperRelated {
  query: string;
}

interface SerperResponse {
  keyword: string;
  country: string;
  search?: {
    organic?: SerperOrganic[];
    peopleAlsoAsk?: SerperQuestion[];
    relatedSearches?: SerperRelated[];
    credits?: number;
  };
  shopping?: {
    shopping?: SerperProduct[];
    credits?: number;
  };
}

export interface NicheAnalysis {
  meta: {
    keyword: string;
    country: string;
    analyzedAt: string;
    signalCount: number;
    /** Data-supplier credits this run cost. Server only. */
    creditsUsed?: number;
    /** Set by the orchestrator: whether each Google source answered, and when. */
    sources?: Pick<SourceChecks, "shopping" | "search">;
  };
  scores: {
    overall: number;
    opportunity: number;
    competition: number;
    demand: number;
    priceHealth: number;
  };
  /**
   * The arithmetic behind each score. Competition is explained as ease
   * (100 − scores.competition), which is how the report shows it.
   * Missing on reports saved before explanations existed.
   * SERVER ONLY: redact.server.ts swaps it for `factors` before a report leaves the server.
   */
  explain?: {
    overall: ScoreExplanation;
    opportunity: ScoreExplanation;
    demand: ScoreExplanation;
    competitionEase: ScoreExplanation;
    priceHealth: ScoreExplanation;
  };
  /** Browser-safe version of `explain`: inputs and their direction, no arithmetic. */
  factors?: ScoreFactors;
  labels: {
    verdict: "GO" | "CAUTION" | "KILL";
    verdictReason: string;
    competitionLevel: "LOW" | "MODERATE" | "HIGH" | "EXTREME";
    demandLevel: "LOW" | "MODERATE" | "HIGH";
    priceHealthLevel: "POOR" | "MODERATE" | "HEALTHY";
  };
  pricing: {
    min: number;
    max: number;
    avg: number;
    median: number;
    currency: string;
    distribution: {
      under25: number;
      tier25to50: number;
      tier50to100: number;
      over100: number;
    };
    priceDispersion: number;
    suggestedEntry: number;
  };
  competition: {
    totalSellers: number;
    uniqueSellers: number;
    marketplaceDominance: number;
    top3Concentration: number;
    topSellers: { name: string; count: number; share: number }[];
    reviewBarrier: number;
    bigPlayerPresence: string[];
  };
  demand: {
    relatedKeywords: string[];
    keywordCount: number;
    buyerQuestions: { question: string; snippet?: string }[];
    questionCount: number;
    searchResultCount: number;
    demandSignals: string[];
  };
  opportunities: {
    nicheAngles: string[];
    contentAngles: string[];
    adCopyHooks: string[];
    underservedNiches: string[];
  };
  risks: {
    warnings: string[];
    killConditions: string[];
  };
  actions: {
    nextSteps: string[];
    goConditions: string[];
  };
  topProducts: {
    title: string;
    price: string;
    rating?: number;
    reviews?: number;
    source: string;
    /** The product's listing. Missing on reports saved before links were kept. */
    link?: string;
  }[];
}

//helpers

/** Turns a buyer question into a line of ad copy; `i` rotates the phrasing so a list doesn't repeat itself. */
function adHook(question: string, i: number): string {
  const bare = question.trim().replace(/\s+/g, " ").replace(/\?+$/, "");
  if (/^how to /i.test(bare)) return `Learn ${bare.charAt(0).toLowerCase()}${bare.slice(1)}, the easy way.`;
  const q = `“${bare}?”`;
  const templates = [
    `Still asking ${q} Here’s the answer.`,
    `${q} You’re not the only one wondering.`,
    `The quick answer to ${q}`,
  ];
  return templates[i % templates.length];
}

/** The URL if it's http(s), else undefined, so a stored link can't carry a javascript: URL. */
function safeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function parsePrice(priceStr?: string): number {
  if (!priceStr) return 0;
  const cleaned = priceStr.replace(/[€$£¥₹,\s]/g, "");
  const normalized = cleaned.replace(",", ".");
  const num = parseFloat(normalized);
  return isNaN(num) ? 0 : num;
}

function detectCurrency(products: SerperProduct[]): string {
  const firstPrice = products.find((p) => p.price)?.price || "";
  if (firstPrice.includes("€")) return "€";
  if (firstPrice.includes("£")) return "£";
  return "$";
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function standardDeviation(arr: number[]): number {
  if (arr.length === 0) return 0;
  const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
  const squareDiffs = arr.map((value) => Math.pow(value - avg, 2));
  return Math.sqrt(squareDiffs.reduce((a, b) => a + b, 0) / arr.length);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

//perculators
// The "How we score" page (app/components/dashboard/ScoringGuide.tsx) describes
// these rules in plain words. Change both together.
// Each calculator returns its score plus the arithmetic behind it, so the report
// can show "Competition 38 = 22 sellers (−40), 45% on big marketplaces (−13)…".

interface Scored {
  score: number;
  explanation: ScoreExplanation;
}

function scored(base: number, parts: ScorePart[], baseLabel?: string): Scored {
  const raw = parts.reduce((sum, p) => sum + p.points, base);
  return { score: clamp(Math.round(raw), 0, 100), explanation: { base, baseLabel, parts } };
}

/** Ease of competing: 100 = open field, 0 = saturated. scores.competition stores 100 − this. */
function calculateCompetitionEase(
  uniqueSellers: number,
  marketplaceDominance: number,
  top3Concentration: number,
  reviewBarrier: number
): Scored {
  return scored(
    100,
    [
      // More sellers = more competition
      {
        label: `${uniqueSellers} seller${uniqueSellers === 1 ? "" : "s"}`,
        points: uniqueSellers <= 5 ? 0 : uniqueSellers <= 15 ? -20 : uniqueSellers <= 30 ? -40 : -60,
      },
      // Amazon/eBay/Walmart dominance = hard to compete
      {
        label: `${Math.round(marketplaceDominance)}% of listings on big marketplaces`,
        points: pts(-marketplaceDominance * 0.3),
      },
      // Top 3 control market = oligopoly
      {
        label: `Top 3 sellers hold ${Math.round(top3Concentration)}% of listings`,
        points: top3Concentration > 70 ? -20 : top3Concentration > 50 ? -10 : 0,
      },
      // Need lots of reviews to compete = barrier
      {
        label: `${Math.round(reviewBarrier).toLocaleString("en-US")} reviews you'd need to compete`,
        points: reviewBarrier > 500 ? -20 : reviewBarrier > 200 ? -10 : reviewBarrier > 50 ? -5 : 0,
      },
    ],
    "Open market"
  );
}

function calculateDemandScore(
  relatedKeywords: number,
  questions: number,
  organicResults: number
): Scored {
  const parts: ScorePart[] = [
    // More keyword variations = more search interest
    { label: `${relatedKeywords} related searches`, points: Math.min(relatedKeywords * 8, 40) },
    // Questions = active buyer research
    { label: `${questions} buyer questions`, points: Math.min(questions * 15, 30) },
    // Full SERP = established category
    { label: `${organicResults} search results`, points: organicResults >= 10 ? 20 : organicResults >= 5 ? 10 : 0 },
  ];
  // Bonus for strong signals
  if (relatedKeywords >= 5 && questions >= 2) {
    parts.push({ label: "Many searches and questions together", points: 10 });
  }
  return scored(0, parts);
}

function calculatePriceHealthScore(prices: number[], priceDispersion: number, currency: string): Scored {
  if (prices.length === 0) return scored(0, [{ label: "No prices found", points: 0 }]);

  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const min = Math.min(...prices);
  // Big gap between min and avg = price floor risk
  const floorRisk = (avg - min) / avg;

  return scored(
    50,
    [
      // High dispersion = pricing freedom; tight = race to bottom
      {
        label: `Price range: ${priceRange(priceDispersion).label.toLowerCase()}`,
        points: priceDispersion > 0.5 ? 25 : priceDispersion > 0.3 ? 15 : priceDispersion > 0.15 ? 5 : -10,
      },
      {
        label: `Cheapest listing is ${Math.round(floorRisk * 100)}% below average`,
        points: floorRisk > 0.7 ? -20 : floorRisk > 0.5 ? -10 : 0,
      },
      // Low avg price = thin margins
      {
        label: `Average price ${currency}${avg.toFixed(2)}`,
        points: avg < 15 ? -15 : avg < 25 ? -5 : avg > 50 ? 10 : 0,
      },
    ],
    "Starting point"
  );
}

function calculateOpportunityScore(
  competitionEase: number,
  demandScore: number,
  priceHealthScore: number
): Scored {
  // High demand + LOW competition + healthy pricing = opportunity
  return scored(0, [
    { label: `Demand ${demandScore} × 35%`, points: pts(demandScore * 0.35) },
    { label: `Ease of competing ${competitionEase} × 40%`, points: pts(competitionEase * 0.4) },
    { label: `Price health ${priceHealthScore} × 25%`, points: pts(priceHealthScore * 0.25) },
  ]);
}

function getVerdict(
  overall: number,
  competition: number,
  demand: number
): { verdict: "GO" | "CAUTION" | "KILL"; reason: string } {

  // Kill conditions
  if (competition >= 85 && demand < 40) {
    return { verdict: "KILL", reason: "Extreme competition with weak demand" };
  }
  if (competition >= 90) {
    return { verdict: "KILL", reason: "Market dominated by big players" };
  }

  // Go conditions
  if (overall >= 65 && competition < 50 && demand >= 50) {
    return { verdict: "GO", reason: "Strong opportunity with manageable competition" };
  }
  if (overall >= 70 && demand >= 60) {
    return { verdict: "GO", reason: "High demand justifies entry" };
  }

  // Caution otherwise
  if (competition >= 60) {
    return { verdict: "CAUTION", reason: "High competition - need differentiation" };
  }
  if (demand < 30) {
    return { verdict: "CAUTION", reason: "Low demand signals - validate before investing" };
  }

  return { verdict: "CAUTION", reason: "Mixed signals - test with small inventory" };
}

//main

export function analyzeNiche(data: SerperResponse): NicheAnalysis {
  const products = data.shopping?.shopping || [];
  const organic = data.search?.organic || [];
  const questions = data.search?.peopleAlsoAsk || [];
  const relatedSearches = data.search?.relatedSearches || [];

  // Parse prices
  const prices = products.map((p) => parsePrice(p.price)).filter((p) => p > 0);
  const currency = detectCurrency(products);

  // Price stats
  const priceMin = prices.length ? Math.min(...prices) : 0;
  const priceMax = prices.length ? Math.max(...prices) : 0;
  const priceAvg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
  const priceMedian = median(prices);
  const priceStdDev = standardDeviation(prices);
  const priceDispersion = priceAvg > 0 ? priceStdDev / priceAvg : 0;

  // Competition analysis
  const sourceCount: Record<string, number> = {};
  products.forEach((p) => {
    const source = p.source.split(" - ")[0].trim();
    sourceCount[source] = (sourceCount[source] || 0) + 1;
  });

  const uniqueSellers = Object.keys(sourceCount).length;
  const sortedSources = Object.entries(sourceCount).sort((a, b) => b[1] - a[1]);

  const top3Count = sortedSources.slice(0, 3).reduce((sum, [, count]) => sum + count, 0);
  const top3Concentration = products.length > 0 ? (top3Count / products.length) * 100 : 0;

  const bigPlayerCount = products.filter((p) => isBigPlayer(p.source)).length;
  const marketplaceDominance = products.length > 0 ? (bigPlayerCount / products.length) * 100 : 0;

  const bigPlayersPresent = [...new Set(
    products.filter((p) => isBigPlayer(p.source)).map((p) => p.source.split(" - ")[0].trim().toLowerCase())
  )];

  // Review barrier
  const topByReviews = [...products]
    .filter((p) => p.ratingCount)
    .sort((a, b) => (b.ratingCount || 0) - (a.ratingCount || 0))
    .slice(0, 5);
  const reviewBarrier = topByReviews.length > 0
    ? topByReviews.reduce((sum, p) => sum + (p.ratingCount || 0), 0) / topByReviews.length
    : 0;

  // Calculate scores
  const ease = calculateCompetitionEase(uniqueSellers, marketplaceDominance, top3Concentration, reviewBarrier);
  // Everything downstream (labels, verdict, recommendations, opportunity) reads
  // competition as intensity: higher = more crowded.
  const competitionScore = 100 - ease.score;
  const demand = calculateDemandScore(relatedSearches.length, questions.length, organic.length);
  const demandScore = demand.score;
  const priceHealth = calculatePriceHealthScore(prices, priceDispersion, currency);
  const priceHealthScore = priceHealth.score;
  const opportunity = calculateOpportunityScore(ease.score, demandScore, priceHealthScore);
  const opportunityScore = opportunity.score;
  const overall = scored(0, [
    { label: `Opportunity ${opportunityScore} × 50%`, points: pts(opportunityScore * 0.5) },
    { label: `Demand ${demandScore} × 25%`, points: pts(demandScore * 0.25) },
    { label: `Price health ${priceHealthScore} × 25%`, points: pts(priceHealthScore * 0.25) },
  ]);
  const overallScore = overall.score;

  const { verdict, reason } = getVerdict(overallScore, competitionScore, demandScore);

  // Build output
  return {
    meta: {
      keyword: data.keyword,
      country: data.country,
      analyzedAt: new Date().toISOString(),
      signalCount: products.length + organic.length,
      creditsUsed: (data.search?.credits || 0) + (data.shopping?.credits || 0),
    },
    scores: {
      overall: overallScore,
      opportunity: opportunityScore,
      competition: competitionScore,
      demand: demandScore,
      priceHealth: priceHealthScore,
    },
    explain: {
      overall: overall.explanation,
      opportunity: opportunity.explanation,
      demand: demand.explanation,
      competitionEase: ease.explanation,
      priceHealth: priceHealth.explanation,
    },
    labels: {
      verdict,
      verdictReason: reason,
      competitionLevel: competitionScore >= 80 ? "EXTREME" : competitionScore >= 60 ? "HIGH" : competitionScore >= 35 ? "MODERATE" : "LOW",
      demandLevel: demandScore >= 60 ? "HIGH" : demandScore >= 30 ? "MODERATE" : "LOW",
      priceHealthLevel: priceHealthScore >= 60 ? "HEALTHY" : priceHealthScore >= 35 ? "MODERATE" : "POOR",
    },
    pricing: {
      min: Math.round(priceMin * 100) / 100,
      max: Math.round(priceMax * 100) / 100,
      avg: Math.round(priceAvg * 100) / 100,
      median: Math.round(priceMedian * 100) / 100,
      currency,
      distribution: {
        under25: prices.filter((p) => p < 25).length,
        tier25to50: prices.filter((p) => p >= 25 && p < 50).length,
        tier50to100: prices.filter((p) => p >= 50 && p < 100).length,
        over100: prices.filter((p) => p >= 100).length,
      },
      priceDispersion: Math.round(priceDispersion * 100) / 100,
      // 25th percentile: cheaper than three in four listings.
      suggestedEntry: Math.round([...prices].sort((a, b) => a - b)[Math.floor(prices.length * 0.25)] || priceAvg),
    },
    competition: {
      totalSellers: products.length,
      uniqueSellers,
      marketplaceDominance: Math.round(marketplaceDominance),
      top3Concentration: Math.round(top3Concentration),
      topSellers: sortedSources.slice(0, 5).map(([name, count]) => ({
        name,
        count,
        share: Math.round((count / products.length) * 100),
      })),
      reviewBarrier: Math.round(reviewBarrier),
      bigPlayerPresence: bigPlayersPresent,
    },
    demand: {
      relatedKeywords: relatedSearches.map((r) => r.query),
      keywordCount: relatedSearches.length,
      buyerQuestions: questions.map((q) => ({ question: q.question, snippet: q.snippet })),
      questionCount: questions.length,
      searchResultCount: organic.length,
      demandSignals: [
        relatedSearches.length >= 5 ? "Strong keyword variations" : null,
        questions.length >= 2 ? "Active buyer questions" : null,
        organic.length >= 10 ? "Full SERP coverage" : null,
      ].filter(Boolean) as string[],
    },
    opportunities: {
      nicheAngles: relatedSearches
        .map((r) => r.query)
        .filter((q) => /for |best |cheap |premium |custom |women|men|kids/i.test(q))
        .slice(0, 5),
      contentAngles: questions.map((q) => q.question),
      adCopyHooks: questions.map((q, i) => adHook(q.question, i)).slice(0, 5),
      underservedNiches: relatedSearches
        .filter((r) => !products.some((p) => p.title.toLowerCase().includes(r.query.toLowerCase())))
        .map((r) => r.query)
        .slice(0, 3),
    },
    risks: {
      warnings: [
        marketplaceDominance > 60 ? `${Math.round(marketplaceDominance)}% market controlled by major marketplaces` : null,
        bigPlayersPresent.includes("amazon") ? "Amazon is actively selling in this niche" : null,
        top3Concentration > 70 ? "Top 3 sellers control over 70% of listings" : null,
        priceDispersion < 0.15 ? "Very tight price competition - race to bottom risk" : null,
        reviewBarrier > 300 ? `Top products average ${Math.round(reviewBarrier)}+ reviews - high trust barrier` : null,
      ].filter(Boolean) as string[],
      killConditions: [
        competitionScore >= 80 ? "Competition score above 80 - extremely saturated" : null,
        marketplaceDominance > 80 ? "Marketplaces control >80% - no room for independents" : null,
        priceHealthScore < 25 ? "Price health critical - margins likely unsustainable" : null,
      ].filter(Boolean) as string[],
    },
    actions: {
      nextSteps: verdict === "GO"
        ? ["Source products from 2-3 suppliers for testing", "Create landing page with top buyer questions addressed"]
        : verdict === "CAUTION"
        ? ["Run small test campaign ($50-100) before inventory", "Research differentiation opportunities"]
        : ["Consider pivoting to related niche", "Look for less competitive alternatives"],
      goConditions: [
        opportunityScore >= 60 ? "Opportunity score indicates viable entry" : null,
        demandScore >= 50 ? "Strong demand signals present" : null,
        questions.length >= 3 ? "Multiple buyer questions = active purchase intent" : null,
      ].filter(Boolean) as string[],
    },
    topProducts: [...products]
      .filter((p) => p.ratingCount)
      .sort((a, b) => (b.ratingCount || 0) - (a.ratingCount || 0))
      .slice(0, 5)
      .map((p) => ({
        title: p.title,
        price: p.price || "N/A",
        rating: p.rating,
        reviews: p.ratingCount,
        source: p.source,
        link: safeHttpUrl(p.link),
      })),
  };
}
