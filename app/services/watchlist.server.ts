/**
 * Watchlist: keywords a shop wants re-checked, per market.
 */

import prisma from "../db.server";
import { normalizeCountry } from "~/lib/markets";
import type { Verdict } from "./history.server";

export interface WatchedKeyword {
  id: string;
  keyword: string;
  country: string;
  lastAction: Verdict | null;
  lastCheckedAt: string | null;
}

/** Every watched keyword, newest first, with the verdict of its latest saved report. */
export async function listWatched(shop: string): Promise<WatchedKeyword[]> {
  const rows = await prisma.watchedKeyword.findMany({ where: { shop }, orderBy: { createdAt: "desc" } });
  return Promise.all(
    rows.map(async (w) => {
      const last = await prisma.analysis.findFirst({
        where: { shop, keyword: w.keyword, country: { in: [w.country, w.country.toUpperCase()] } },
        orderBy: { createdAt: "desc" },
        select: { action: true, createdAt: true },
      });
      return {
        id: w.id,
        keyword: w.keyword,
        country: w.country,
        lastAction: (last?.action as Verdict | undefined) ?? null,
        lastCheckedAt: last?.createdAt.toISOString() ?? null,
      };
    }),
  );
}

export async function findWatched(shop: string, keyword: string, country: string) {
  const c = normalizeCountry(country);
  if (!c) return null;
  return prisma.watchedKeyword.findUnique({
    where: { shop_keyword_country: { shop, keyword: keyword.trim(), country: c } },
    select: { id: true },
  });
}

export type WatchResult = { ok: true; id: string } | { ok: false; message: string };

/** Adds a keyword; adding one that's already watched is a no-op that returns the existing row. */
export async function addWatched(shop: string, keyword: string, country: string): Promise<WatchResult> {
  const k = keyword.trim();
  const c = normalizeCountry(country);
  if (k.length < 2) return { ok: false, message: "Enter a keyword of at least 2 characters." };
  if (!c) return { ok: false, message: "Choose a supported market." };
  const row = await prisma.watchedKeyword.upsert({
    where: { shop_keyword_country: { shop, keyword: k, country: c } },
    create: { shop, keyword: k, country: c },
    update: {},
    select: { id: true },
  });
  return { ok: true, id: row.id };
}

// ================================================
// WHAT CHANGED THIS WEEK
// ================================================

/** Score moves smaller than this aren't worth flagging as a change. */
const SCORE_CHANGE = 5;

export interface TrackedChange {
  keyword: string;
  country: string;
  from: { action: Verdict; score: number; at: string };
  to: { action: Verdict; score: number; at: string };
  /** Latest saved report, to link to. */
  analysisId: string;
}

export interface TrackedChanges {
  tracked: number;
  days: number;
  changed: TrackedChange[];
}

/**
 * Watched keywords whose latest report in the last `days` differs from the report
 * before it: a new verdict, or an overall score that moved by SCORE_CHANGE or more.
 */
export async function trackedChanges(shop: string, days = 7): Promise<TrackedChanges> {
  const watched = await prisma.watchedKeyword.findMany({ where: { shop }, orderBy: { createdAt: "desc" } });
  if (watched.length === 0) return { tracked: 0, days, changed: [] };

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const changed: TrackedChange[] = [];

  for (const w of watched) {
    const [latest, before] = await prisma.analysis.findMany({
      where: { shop, keyword: w.keyword, country: { in: [w.country, w.country.toUpperCase()] } },
      orderBy: { createdAt: "desc" },
      take: 2,
      select: { id: true, action: true, overallScore: true, createdAt: true },
    });
    if (!latest || !before || latest.createdAt < since) continue;

    const moved = Math.abs(Math.round(latest.overallScore) - Math.round(before.overallScore)) >= SCORE_CHANGE;
    if (latest.action === before.action && !moved) continue;

    changed.push({
      keyword: w.keyword,
      country: w.country,
      from: { action: before.action as Verdict, score: Math.round(before.overallScore), at: before.createdAt.toISOString() },
      to: { action: latest.action as Verdict, score: Math.round(latest.overallScore), at: latest.createdAt.toISOString() },
      analysisId: latest.id,
    });
  }

  return { tracked: watched.length, days, changed };
}

export async function removeWatched(shop: string, id: string): Promise<boolean> {
  const { count } = await prisma.watchedKeyword.deleteMany({ where: { shop, id } });
  return count > 0;
}
