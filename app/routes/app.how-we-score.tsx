/**
 * MarketOracle — how scores, verdicts and forecasts are worked out.
 */

import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { ScoringGuide } from "~/components/dashboard/ScoringGuide";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return null;
};

export default function HowWeScore() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />
        <div className="mb-6 grid max-w-[640px] gap-2">
          <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em]">How we score</h1>
          <p className="text-lg text-muted-foreground">
            Every number in a report, worked out in the open. Signals, not guarantees.
          </p>
        </div>
        <ScoringGuide />
      </main>
    </div>
  );
}
