/**
 * Subscription plans. Shared by the server (limits) and the Settings page (plan cards),
 * so it must stay free of server-only imports.
 */

export type PlanId = "free" | "growth" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  priceMonthly: number; // USD
  monthlyAnalyses: number | null; // null = unlimited
  features: string[];
}

// TODO(billing): keep in sync with the plans configured in the Partner Dashboard (managed pricing).
export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    monthlyAnalyses: 10,
    features: ["10 analyses a month", "Full market reports", "30 days of history"],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 19,
    monthlyAnalyses: 100,
    features: ["100 analyses a month", "Keyword alerts", "1 year of history", "CSV export"],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 49,
    monthlyAnalyses: null,
    features: ["Unlimited analyses", "Keyword alerts", "Unlimited history", "CSV export", "Weekly digest"],
  },
];
