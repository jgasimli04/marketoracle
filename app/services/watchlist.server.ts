/**
 * Watchlist — keywords a shop wants re-checked, per market.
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

export async function removeWatched(shop: string, id: string): Promise<boolean> {
  const { count } = await prisma.watchedKeyword.deleteMany({ where: { shop, id } });
  return count > 0;
}
