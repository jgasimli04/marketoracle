/**
 * Settings page data.
 *
 * The UI is built against the SettingsData shape below. Parts of it are real
 * today (usage counts, history stats, the automatic market); the rest returns
 * placeholder values until the feature behind it exists. Each section has a
 * `wired` flag: false shows a "Preview" badge in the UI. Flip it to true once
 * that section reads and writes real data.
 *
 * TODO markers below show what to replace.
 */

import { COUNTRIES, DEFAULT_COUNTRY } from "~/lib/markets";
import { getRecentSearches, historyStats, monthlyCounts } from "./history.server";
import type { RecentSearch } from "./history.server";
import { getUsage } from "./usage.server";
import { addWatched, listWatched, removeWatched } from "./watchlist.server";
import type { WatchedKeyword } from "./watchlist.server";
import { PLANS } from "~/lib/plans";
import type { PlanId } from "~/lib/plans";

// ================================================
// SHAPE
// ================================================

export type SectionId = "plan" | "market" | "alerts" | "data" | "display";
export type RetentionDays = 30 | 90 | 365 | 0; // 0 = keep forever
export type CurrencyPref = "auto" | "USD" | "EUR" | "GBP" | "CAD" | "AUD";

export type { WatchedKeyword };

export interface SettingsData {
  plan: {
    current: PlanId;
    status: "active" | "trial";
    renewsAt: string | null; // ISO date
  };
  usage: {
    used: number;
    limit: number | null; // null = unlimited
    resetsAt: string; // ISO date, first day of next month (UTC)
    months: { month: string; count: number }[];
  };
  market: {
    mode: "auto" | "fixed";
    fixed: string | null;
    autoResolved: string; // what "automatic" currently picks
  };
  alerts: {
    email: string | null;
    verdictChange: boolean;
    tariffNews: boolean;
    weeklyDigest: boolean;
    watched: WatchedKeyword[];
    suggestions: RecentSearch[]; // recent searches not yet watched
  };
  data: {
    retentionDays: RetentionDays;
    reportCount: number;
    oldestReport: string | null;
  };
  display: {
    currency: CurrencyPref;
  };
  wired: Record<SectionId, boolean>;
}

// ================================================
// LOAD
// ================================================

export async function getSettings(shop: string, opts: { email?: string | null } = {}): Promise<SettingsData> {
  const [usage, months, stats, recent, watched] = await Promise.all([
    getUsage(shop),
    monthlyCounts(shop, 6),
    historyStats(shop),
    getRecentSearches(shop, 5),
    listWatched(shop),
  ]);

  const now = new Date();
  const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();

  // TODO(billing): read the shop's active subscription instead of assuming Free.
  const current: PlanId = "free";
  const planLimit = PLANS.find((p) => p.id === current)?.monthlyAnalyses ?? null;

  return {
    plan: { current, status: "active", renewsAt: null },
    usage: {
      used: usage?.used ?? months[months.length - 1]?.count ?? 0,
      // Until billing exists, show the env limit if set, else the Free plan's allowance.
      limit: usage?.limit ?? planLimit,
      resetsAt,
      months,
    },
    // TODO(settings): persist market preference per shop (e.g. a ShopSettings table).
    market: { mode: "auto", fixed: null, autoResolved: recent[0]?.country ?? DEFAULT_COUNTRY },
    alerts: {
      email: opts.email ?? null,
      verdictChange: true,
      tariffNews: true,
      weeklyDigest: false,
      watched,
      suggestions: recent.filter(
        (r) => !watched.some((w) => w.keyword.toLowerCase() === r.keyword.toLowerCase() && w.country === r.country),
      ),
    },
    // TODO(settings): persist retention and run a cleanup job that enforces it.
    data: { retentionDays: 0, reportCount: stats.total, oldestReport: stats.oldest },
    // TODO(settings): persist currency and apply it when formatting report prices.
    display: { currency: "auto" },
    wired: { plan: false, market: false, alerts: false, data: false, display: false },
  };
}

// ================================================
// SAVE
// ================================================

export type SettingsIntent =
  | "market"
  | "alerts"
  | "watch-add"
  | "watch-remove"
  | "retention"
  | "export"
  | "clear-history"
  | "display"
  | "change-plan";

export interface SaveResult {
  intent: SettingsIntent;
  ok: boolean;
  /** False while the intent is a stub: the UI says the change wasn't saved. */
  persisted: boolean;
  message: string;
}

const SUPPORTED = new Set<string>(COUNTRIES.map((c) => c.value));

export async function saveSettings(shop: string, intent: SettingsIntent, form: FormData): Promise<SaveResult> {
  const stub = (message: string): SaveResult => ({ intent, ok: true, persisted: false, message });

  switch (intent) {
    case "market": {
      const mode = form.get("mode");
      const fixed = String(form.get("fixed") ?? "");
      if (mode === "fixed" && !SUPPORTED.has(fixed)) {
        return { intent, ok: false, persisted: false, message: "Choose a supported market." };
      }
      // TODO(settings): upsert ShopSettings.defaultMarket (null for automatic).
      return stub("Default market isn't saved yet.");
    }
    case "alerts":
      // TODO(alerts): upsert notification preferences.
      return stub("Alert preferences aren't saved yet.");
    case "watch-add": {
      // TODO(alerts): a scheduled job that re-runs watched keywords and sends the alerts.
      const res = await addWatched(shop, String(form.get("keyword") ?? ""), String(form.get("country") ?? ""));
      return res.ok
        ? { intent, ok: true, persisted: true, message: "Watching." }
        : { intent, ok: false, persisted: false, message: res.message };
    }
    case "watch-remove":
      await removeWatched(shop, String(form.get("id") ?? ""));
      return { intent, ok: true, persisted: true, message: "Removed." };
    case "retention":
      // TODO(settings): persist retention; cleanup job deletes older Analysis rows.
      return stub("Retention isn't saved yet.");
    case "export":
      // TODO(data): serve a CSV from a resource route. In the embedded admin, fetch it
      // with the session token (authenticatedFetch) rather than a plain link.
      return stub("Export isn't available yet.");
    case "clear-history":
      // TODO(data): prisma.analysis.deleteMany({ where: { shop } }).
      return stub("History wasn't cleared. This is a preview.");
    case "display":
      // TODO(settings): persist currency preference.
      return stub("Display preferences aren't saved yet.");
    case "change-plan":
      // TODO(billing): redirect to Shopify's managed pricing page:
      // https://admin.shopify.com/store/{store}/charges/{app-handle}/pricing_plans
      return stub("Plan changes go through Shopify billing, which isn't connected yet.");
    default:
      return { intent, ok: false, persisted: false, message: "Unknown action." };
  }
}
