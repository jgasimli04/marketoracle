/**
 * Oraken: a saved analysis, re-rendered from History.
 */

import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useNavigate } from "react-router";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { authenticate } from "../shopify.server";
import { findPreviousRun, getAnalysis, shareUrl } from "../services/history.server";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { Results } from "~/components/dashboard/Results";
import { useVerdictTheme } from "~/components/dashboard/verdictTheme";
import { RunDiffCard } from "~/components/dashboard/RunDiff";
import { snapshotOf } from "~/lib/diff";
import { countryLabel, formatDate } from "~/components/dashboard/history";
import { Button } from "~/components/ui/button";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const saved = await getAnalysis(session.shop, params.id ?? "");
  if (!saved) throw new Response("Report not found", { status: 404 });
  const { shareToken, ...rest } = saved;
  const { keyword, country } = saved.analysis.meta;
  const previous = await findPreviousRun(session.shop, keyword, country, new Date(saved.createdAt));
  return { ...rest, previous, shareUrl: shareToken ? shareUrl(request, shareToken) : null };
};

export default function SavedReport() {
  const { id, analysis, createdAt, previous, shareUrl: liveShareUrl } = useLoaderData<typeof loader>();
  const { keyword, country } = analysis.meta;
  const navigate = useNavigate();
  // Same verdict-colored theme as a fresh report on the Analyze page.
  useVerdictTheme(analysis.recommendations.action);
  // Related keywords open a fresh analysis on the Analyze page (run=1 starts it right away).
  const explore = (k: string) =>
    navigate(`/app?keyword=${encodeURIComponent(k)}&country=${country.toLowerCase()}&run=1`);

  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <Link
              to="/app/history"
              className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
            >
              <ArrowLeft className="size-4" />
              History
            </Link>
            <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em] break-words">{keyword}</h1>
            <p className="text-sm text-muted-foreground tabular-nums">
              {countryLabel(country)} · Saved{" "}
              <time dateTime={createdAt} suppressHydrationWarning>
                {formatDate(createdAt)}
              </time>
            </p>
          </div>
          <Button asChild variant="outline">
            {/* run=1 starts it straight away; the Analyze page then shows what changed since the last run */}
            <Link to={`/app?keyword=${encodeURIComponent(keyword)}&country=${country.toLowerCase()}&run=1`}>
              <RefreshCw />
              Re-run
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-12 gap-4">
          {previous && (
            <RunDiffCard previous={previous} previousId={previous.id} current={snapshotOf(analysis, createdAt)} />
          )}
          <Results analysis={analysis} analysisId={id} shareUrl={liveShareUrl} onExplore={explore} />
        </div>
      </main>
    </div>
  );
}

export function ErrorBoundary() {
  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8">
        <AppHeader />
        <div className="grid justify-items-start gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.01em]">Report not found</h1>
          <p className="text-muted-foreground">It may have been deleted, or it belongs to another store.</p>
          <Button asChild variant="outline">
            <Link to="/app/history">Back to History</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
