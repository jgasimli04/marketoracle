/**
 * Analysis history: persists completed reports per shop (Prisma / SQLite).
 */

import { randomBytes } from "node:crypto";
import prisma from "../db.server";
import type { ComprehensiveAnalysis } from "./analyze.server";
import { redactAnalysis } from "./redact.server";
import { snapshotOf } from "~/lib/diff";
import type { RunSnapshot } from "~/lib/diff";

export type Verdict = ComprehensiveAnalysis["recommendations"]["action"];
export type RiskLevel = ComprehensiveAnalysis["recommendations"]["riskLevel"];

export interface AnalysisSummary {
  id: string;
  keyword: string;
  country: string;
  action: Verdict;
  riskLevel: RiskLevel;
  overallScore: number;
  avgPrice: number | null;
  currency: string | null;
  createdAt: string;
  /** The run before this one for the same keyword + market, if any. */
  previous: { overallScore: number; action: Verdict; createdAt: string } | null;
}

export const PAGE_SIZE = 20;

/** Runs count as the same niche when keyword (any case) and market match. */
export const nicheKey = (keyword: string, country: string) =>
  `${keyword.trim().toLowerCase()}|${country.trim().toLowerCase()}`;

/** Older rows stored the market code upper-case; match either. */
const countryVariants = (c: string) => [...new Set([c.toLowerCase(), c.toUpperCase()])];

export async function saveAnalysis(shop: string, analysis: ComprehensiveAnalysis): Promise<string> {
  const { meta, nicheAnalysis, recommendations } = analysis;
  const row = await prisma.analysis.create({
    data: {
      shop,
      keyword: meta.keyword,
      country: meta.country,
      action: recommendations.action,
      riskLevel: recommendations.riskLevel,
      overallScore: nicheAnalysis.scores.overall,
      avgPrice: nicheAnalysis.pricing.avg || null,
      currency: nicheAnalysis.pricing.currency || null,
      result: JSON.stringify(analysis),
    },
    select: { id: true },
  });
  return row.id;
}

export async function listAnalyses(
  shop: string,
  opts: { q?: string; action?: Verdict; country?: string; page?: number } = {},
): Promise<{ items: AnalysisSummary[]; total: number; page: number; pageCount: number }> {
  const where = {
    shop,
    ...(opts.q ? { keyword: { contains: opts.q } } : {}),
    ...(opts.action ? { action: opts.action } : {}),
    ...(opts.country ? { country: { in: countryVariants(opts.country) } } : {}),
  };

  const total = await prisma.analysis.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, opts.page ?? 1), pageCount);

  const rows = await prisma.analysis.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      keyword: true,
      country: true,
      action: true,
      riskLevel: true,
      overallScore: true,
      avgPrice: true,
      currency: true,
      createdAt: true,
    },
  });

  // Previous run of each listed niche. Keyword case differs between runs and SQLite
  // can't match case-insensitively through Prisma, so match in memory on the light columns.
  const earlier = rows.length
    ? await prisma.analysis.findMany({
        where: {
          shop,
          createdAt: { lt: rows[0].createdAt },
          country: { in: [...new Set(rows.flatMap((r) => countryVariants(r.country)))] },
        },
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: { keyword: true, country: true, overallScore: true, action: true, createdAt: true },
      })
    : [];
  const previousOf = (r: (typeof rows)[number]) => {
    const key = nicheKey(r.keyword, r.country);
    const p = earlier.find((e) => e.createdAt < r.createdAt && nicheKey(e.keyword, e.country) === key);
    return p ? { overallScore: p.overallScore, action: p.action as Verdict, createdAt: p.createdAt.toISOString() } : null;
  };

  return {
    items: rows.map((r) => ({
      ...r,
      action: r.action as Verdict,
      riskLevel: r.riskLevel as RiskLevel,
      createdAt: r.createdAt.toISOString(),
      previous: previousOf(r),
    })),
    total,
    page,
    pageCount,
  };
}

export interface HistoryOverview {
  total: number;
  lastWeek: number;
  niches: number;
  avgScore: number | null;
  verdicts: Record<Verdict, number>;
}

/** Store-wide numbers for the stat cards above the History list (ignores filters). */
export async function historyOverview(shop: string): Promise<HistoryOverview> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [agg, lastWeek, pairs, verdicts] = await Promise.all([
    prisma.analysis.aggregate({ where: { shop }, _count: { _all: true }, _avg: { overallScore: true } }),
    prisma.analysis.count({ where: { shop, createdAt: { gte: weekAgo } } }),
    prisma.analysis.groupBy({ by: ["keyword", "country"], where: { shop } }),
    countByVerdict(shop),
  ]);
  // Keyword case and market-code case vary between runs; count them as one niche.
  const niches = new Set(pairs.map((p) => nicheKey(p.keyword, p.country))).size;
  return {
    total: agg._count._all,
    lastWeek,
    niches,
    avgScore: agg._avg.overallScore,
    verdicts,
  };
}

/** Reports per verdict under the current search and market filter (verdict filter ignored), for the History tabs. */
export async function countByVerdict(
  shop: string,
  opts: { q?: string; country?: string } = {},
): Promise<Record<Verdict, number>> {
  const groups = await prisma.analysis.groupBy({
    by: ["action"],
    where: {
      shop,
      ...(opts.q ? { keyword: { contains: opts.q } } : {}),
      ...(opts.country ? { country: { in: countryVariants(opts.country) } } : {}),
    },
    _count: { _all: true },
  });
  const counts: Record<Verdict, number> = { ENTER: 0, WAIT: 0, AVOID: 0 };
  for (const g of groups) if (g.action in counts) counts[g.action as Verdict] = g._count._all;
  return counts;
}

/** Every report matching the History filters, newest first, for CSV export. */
export async function listAnalysesForExport(
  shop: string,
  opts: { q?: string; action?: Verdict; country?: string } = {},
  limit = 5000,
) {
  return prisma.analysis.findMany({
    where: {
      shop,
      ...(opts.q ? { keyword: { contains: opts.q } } : {}),
      ...(opts.action ? { action: opts.action } : {}),
      ...(opts.country ? { country: { in: countryVariants(opts.country) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      keyword: true,
      country: true,
      action: true,
      riskLevel: true,
      overallScore: true,
      avgPrice: true,
      currency: true,
      createdAt: true,
    },
  });
}

export async function getAnalysis(
  shop: string,
  id: string,
): Promise<{ id: string; createdAt: string; shareToken: string | null; analysis: ComprehensiveAnalysis } | null> {
  const row = await prisma.analysis.findFirst({ where: { id, shop } });
  if (!row) return null;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    shareToken: row.shareToken,
    analysis: redactAnalysis(JSON.parse(row.result) as ComprehensiveAnalysis),
  };
}

/** Markets this shop has saved reports for, lower-case, for the History filter. */
export async function listCountries(shop: string): Promise<string[]> {
  const rows = await prisma.analysis.findMany({ where: { shop }, distinct: ["country"], select: { country: true } });
  return [...new Set(rows.map((r) => r.country.toLowerCase()))].sort();
}

/**
 * The most recent run of the same keyword + market before `before` (default: now),
 * reduced to what a diff needs. Null when this is the first run.
 */
export async function findPreviousRun(
  shop: string,
  keyword: string,
  country: string,
  before?: Date,
): Promise<(RunSnapshot & { id: string }) | null> {
  const key = nicheKey(keyword, country);
  const candidates = await prisma.analysis.findMany({
    where: { shop, country: { in: countryVariants(country) }, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { id: true, keyword: true, country: true },
  });
  const hit = candidates.find((c) => nicheKey(c.keyword, c.country) === key);
  if (!hit) return null;
  const row = await prisma.analysis.findUnique({ where: { id: hit.id } });
  if (!row) return null;
  return { id: row.id, ...snapshotOf(JSON.parse(row.result) as ComprehensiveAnalysis, row.createdAt.toISOString()) };
}

// ================================================
// SHARE LINKS
// ================================================

/**
 * Turns a read-only share link on (returns its token, reusing a live one) or off (returns null).
 * Null result with `found: false` means the report isn't this shop's.
 */
export async function setShared(
  shop: string,
  id: string,
  on: boolean,
): Promise<{ found: boolean; token: string | null }> {
  const row = await prisma.analysis.findFirst({ where: { id, shop }, select: { shareToken: true } });
  if (!row) return { found: false, token: null };
  if (on && row.shareToken) return { found: true, token: row.shareToken };
  // 32 random bytes: unguessable, and the only thing that grants access.
  const token = on ? randomBytes(32).toString("base64url") : null;
  await prisma.analysis.update({ where: { id }, data: { shareToken: token } });
  return { found: true, token };
}

/** Public URL of a share link. Uses the request origin when SHOPIFY_APP_URL isn't set (local dev). */
export function shareUrl(request: Request, token: string): string {
  const origin = (process.env.SHOPIFY_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
  return `${origin}/r/${token}`;
}

/** A report opened through its share link. Null once sharing is turned off. */
export async function getSharedAnalysis(
  token: string,
): Promise<{ createdAt: string; analysis: ComprehensiveAnalysis } | null> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const row = await prisma.analysis.findUnique({ where: { shareToken: token } });
  if (!row) return null;
  return { createdAt: row.createdAt.toISOString(), analysis: redactAnalysis(JSON.parse(row.result) as ComprehensiveAnalysis) };
}

export interface RecentSearch {
  keyword: string;
  country: string; // lower-case market code, as the search form uses it
}

/** Most recent distinct keyword + market pairs, newest first. */
export async function getRecentSearches(shop: string, limit = 5): Promise<RecentSearch[]> {
  const rows = await prisma.analysis.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
    take: limit * 6, // headroom for repeats; dedupe below
    select: { keyword: true, country: true },
  });

  const seen = new Set<string>();
  const out: RecentSearch[] = [];
  for (const r of rows) {
    const country = r.country.toLowerCase();
    const key = `${r.keyword.toLowerCase()}|${country}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ keyword: r.keyword, country });
    if (out.length >= limit) break;
  }
  return out;
}

/** Analyses run since the start of the current UTC calendar month. */
export async function countAnalysesThisMonth(shop: string): Promise<number> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return prisma.analysis.count({ where: { shop, createdAt: { gte: monthStart } } });
}

/** Analyses per calendar month (UTC), oldest first, including the current month. */
export async function monthlyCounts(shop: string, months = 6): Promise<{ month: string; count: number }[]> {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const rows = await prisma.analysis.findMany({
    where: { shop, createdAt: { gte: start } },
    select: { createdAt: true },
  });

  const buckets = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    return { month: d.toISOString().slice(0, 7), count: 0 }; // "YYYY-MM"
  });
  for (const r of rows) {
    const b = buckets.find((x) => x.month === r.createdAt.toISOString().slice(0, 7));
    if (b) b.count++;
  }
  return buckets;
}

/** Total saved reports and the oldest one's date. */
export async function historyStats(shop: string): Promise<{ total: number; oldest: string | null }> {
  const [total, oldest] = await Promise.all([
    prisma.analysis.count({ where: { shop } }),
    prisma.analysis.findFirst({ where: { shop }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  return { total, oldest: oldest?.createdAt.toISOString() ?? null };
}

export async function deleteAnalysis(shop: string, id: string): Promise<boolean> {
  const { count } = await prisma.analysis.deleteMany({ where: { id, shop } });
  return count > 0;
}
