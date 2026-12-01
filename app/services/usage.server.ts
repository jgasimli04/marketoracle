/**
 * Monthly analysis allowance.
 *
 * Billing isn't wired up yet, so the limit comes from MONTHLY_ANALYSIS_LIMIT.
 * Unset (the default) means unlimited: no counter is shown and nothing is
 * blocked. When billing lands, make getMonthlyLimit() look up the
 * shop's plan (pass it the shop); the counter and enforcement already use it.
 */

import { countAnalysesThisMonth } from "./history.server";

export interface Usage {
  used: number;
  limit: number;
  remaining: number;
}

function getMonthlyLimit(): number | null {
  const n = Number.parseInt(process.env.MONTHLY_ANALYSIS_LIMIT ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Null when the shop has no limit. */
export async function getUsage(shop: string): Promise<Usage | null> {
  const limit = getMonthlyLimit();
  if (limit === null) return null;
  const used = await countAnalysesThisMonth(shop);
  return { used, limit, remaining: Math.max(0, limit - used) };
}
