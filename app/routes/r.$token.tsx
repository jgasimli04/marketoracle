/**
 * Public, read-only view of a shared report: /r/:token.
 * No Shopify session; the unguessable token is the only key. Turning sharing
 * off (or deleting the report) makes the link stop working.
 */

import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { getSharedAnalysis } from "../services/history.server";
import { Lockup } from "~/components/brand";
import { Results } from "~/components/dashboard/Results";
import { useVerdictTheme } from "~/components/dashboard/verdictTheme";
import { ReadOnlyContext } from "~/components/dashboard/reportView";
import { countryLabel, formatDate } from "~/components/dashboard/history";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const shared = await getSharedAnalysis(params.token ?? "");
  if (!shared) throw new Response("Not found", { status: 404 });
  return shared;
};

export const headers: HeadersFunction = () => ({
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "private, no-store",
});

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: data ? `${data.analysis.meta.keyword} · Oraken report` : "Report unavailable · Oraken" },
  { name: "robots", content: "noindex, nofollow" },
];

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Lockup />
          <span className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
            Shared report · read-only
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}

export default function SharedReport() {
  const { analysis, createdAt } = useLoaderData<typeof loader>();
  const { keyword, country } = analysis.meta;
  useVerdictTheme(analysis.recommendations.action);

  return (
    <Shell>
      <div className="mb-6 grid gap-2">
        <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em] break-words">{keyword}</h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          {countryLabel(country)} · Analyzed{" "}
          <time dateTime={createdAt} suppressHydrationWarning>
            {formatDate(createdAt)}
          </time>
        </p>
      </div>

      <ReadOnlyContext.Provider value={true}>
        <div className="grid grid-cols-12 gap-4">
          <Results analysis={analysis} />
        </div>
      </ReadOnlyContext.Provider>

      <p className="mt-8 text-xs text-muted-foreground">
        Market data reflects listings and news at the time of analysis. Signals, not guarantees.{" "}
        <a href="/how-we-score" className="font-medium text-accent-text hover:underline">
          How we score
        </a>
        . Made with Oraken.
      </p>
    </Shell>
  );
}

export function ErrorBoundary() {
  return (
    <Shell>
      <div className="grid justify-items-start gap-3">
        <h1 className="text-2xl font-bold tracking-[-0.01em]">This report isn&apos;t available</h1>
        <p className="text-muted-foreground">The link may have been turned off by the store that shared it.</p>
      </div>
    </Shell>
  );
}
