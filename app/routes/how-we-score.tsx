/**
 * Public copy of "How we score", linked from shared reports (/r/:token) and
 * usable as the methodology link in the app listing. No Shopify session.
 */

import type { MetaFunction } from "react-router";
import { Lockup } from "~/components/brand";
import { ScoringGuide } from "~/components/dashboard/ScoringGuide";

export const meta: MetaFunction = () => [
  { title: "How we score · MarketOracle" },
  {
    name: "description",
    content: "How MarketOracle turns prices, search demand and news into scores and an Enter, Wait or Avoid verdict.",
  },
];

export default function PublicHowWeScore() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <header className="mb-6">
          <Lockup />
        </header>
        <div className="mb-6 grid max-w-[640px] gap-2">
          <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em]">How we score</h1>
          <p className="text-lg text-muted-foreground">
            Every number in a MarketOracle report, worked out in the open. Signals, not guarantees.
          </p>
        </div>
        <ScoringGuide />
      </main>
    </div>
  );
}
