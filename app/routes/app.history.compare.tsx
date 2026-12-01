/**
 * MarketOracle — 2–3 saved reports side by side, one column per niche.
 * Opened from History with ?ids=a&ids=b[&ids=c].
 */

import type { ReactNode } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { ArrowLeft, Trophy, X } from "lucide-react";
import { authenticate } from "../shopify.server";
import { MAX_COMPARE, getAnalysesForCompare } from "../services/history.server";
import type { ComprehensiveAnalysis } from "../services/analyze.server";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { VerdictBadge, countryLabel, formatDate } from "~/components/dashboard/history";
import { ScoreRing } from "~/components/brand";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { cn } from "~/lib/utils";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  // Accept ?ids=a&ids=b and ?ids=a,b
  const ids = url.searchParams
    .getAll("ids")
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter(Boolean);
  const reports = await getAnalysesForCompare(session.shop, ids);
  return { reports, maxCompare: MAX_COMPARE };
};

// ================================================
// ROWS
// ================================================

type Report = { id: string; createdAt: string; analysis: ComprehensiveAnalysis };

/** Which way is better for someone deciding whether to stock the product. */
type Better = "higher" | "lower" | null;

interface Row {
  label: string;
  hint?: string;
  /** Number used to pick the best column; null leaves the cell unranked. */
  value: (a: ComprehensiveAnalysis) => number | null;
  render: (a: ComprehensiveAnalysis, r: Report) => ReactNode;
  better: Better;
}

const money = (n: number | null | undefined, currency?: string | null) =>
  n ? `${currency ?? ""}${n.toFixed(2)}` : "—";
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const score = (n: number) => (
  <span className="inline-flex items-center gap-2">
    <ScoreRing value={n} size={32} stroke={3} />
  </span>
);

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "Verdict",
    rows: [
      {
        label: "Signal",
        better: "higher",
        value: (a) => ({ AVOID: 0, WAIT: 1, ENTER: 2 })[a.recommendations.action],
        render: (a) => <VerdictBadge action={a.recommendations.action} />,
      },
      {
        label: "Overall score",
        better: "higher",
        value: (a) => a.nicheAnalysis.scores.overall,
        render: (a) => score(a.nicheAnalysis.scores.overall),
      },
      {
        label: "Risk",
        better: "lower",
        value: (a) => a.recommendations.riskScore,
        render: (a) => <Badge variant="outline">{title(a.recommendations.riskLevel)}</Badge>,
      },
    ],
  },
  {
    title: "Market health",
    rows: [
      {
        label: "Opportunity",
        better: "higher",
        value: (a) => a.nicheAnalysis.scores.opportunity,
        render: (a) => score(a.nicheAnalysis.scores.opportunity),
      },
      {
        label: "Demand",
        better: "higher",
        value: (a) => a.nicheAnalysis.scores.demand,
        render: (a) => score(a.nicheAnalysis.scores.demand),
      },
      {
        label: "Competition ease",
        hint: "100 − competition intensity",
        better: "higher",
        value: (a) => 100 - a.nicheAnalysis.scores.competition,
        render: (a) => score(100 - a.nicheAnalysis.scores.competition),
      },
      {
        label: "Price health",
        better: "higher",
        value: (a) => a.nicheAnalysis.scores.priceHealth,
        render: (a) => score(a.nicheAnalysis.scores.priceHealth),
      },
      {
        label: "News sentiment",
        hint: "−100 to +100",
        better: "higher",
        value: (a) => a.sentimentAnalysis?.score ?? null,
        render: (a) =>
          a.sentimentAnalysis ? (
            <span className="tabular-nums">
              {Math.round(a.sentimentAnalysis.score * 100)}{" "}
              <span className="text-muted-foreground">· {title(a.sentimentAnalysis.trend)}</span>
            </span>
          ) : (
            "—"
          ),
      },
    ],
  },
  {
    title: "Pricing",
    rows: [
      {
        label: "Average price",
        better: null,
        value: () => null,
        render: (a) => money(a.nicheAnalysis.pricing.avg, a.nicheAnalysis.pricing.currency),
      },
      {
        label: "Price range",
        better: null,
        value: () => null,
        render: (a) => {
          const p = a.nicheAnalysis.pricing;
          return p.max ? `${money(p.min, p.currency)} – ${money(p.max, p.currency)}` : "—";
        },
      },
      {
        label: "Suggested entry",
        better: null,
        value: () => null,
        render: (a) => money(a.nicheAnalysis.pricing.suggestedEntry, a.nicheAnalysis.pricing.currency),
      },
      {
        label: "7-day forecast",
        better: null,
        value: () => null,
        render: (a) => {
          const p = a.predictions;
          const pct = p.priceChangePercent;
          return (
            <span className="tabular-nums">
              {title(p.priceTrend)}
              {pct != null && (
                <span className="text-muted-foreground">
                  {" "}
                  ({pct > 0 ? "+" : pct < 0 ? "−" : ""}
                  {Math.abs(pct).toFixed(1)}%)
                </span>
              )}
            </span>
          );
        },
      },
    ],
  },
  {
    title: "Competition",
    rows: [
      {
        label: "Unique sellers",
        better: "lower",
        value: (a) => a.nicheAnalysis.competition.uniqueSellers,
        render: (a) => a.nicheAnalysis.competition.uniqueSellers.toLocaleString("en-US"),
      },
      {
        label: "Big marketplaces hold",
        better: "lower",
        value: (a) => a.nicheAnalysis.competition.marketplaceDominance,
        render: (a) => `${a.nicheAnalysis.competition.marketplaceDominance}%`,
      },
      {
        label: "Top 3 sellers hold",
        better: "lower",
        value: (a) => a.nicheAnalysis.competition.top3Concentration,
        render: (a) => `${a.nicheAnalysis.competition.top3Concentration}%`,
      },
      {
        label: "Review barrier",
        hint: "Avg reviews on the top 5",
        better: "lower",
        value: (a) => a.nicheAnalysis.competition.reviewBarrier,
        render: (a) => a.nicheAnalysis.competition.reviewBarrier.toLocaleString("en-US"),
      },
      {
        label: "Regulatory alerts",
        better: "lower",
        value: (a) => a.regulatoryAlerts?.alertCount ?? 0,
        render: (a) => a.regulatoryAlerts?.alertCount ?? 0,
      },
    ],
  },
];

/** Index of the single best column, or null when tied or not ranked. */
function bestIndex(row: Row, reports: Report[]): number | null {
  if (!row.better || reports.length < 2) return null;
  const vals = reports.map((r) => row.value(r.analysis));
  if (vals.some((v) => v == null)) return null;
  const nums = vals as number[];
  const target = row.better === "higher" ? Math.max(...nums) : Math.min(...nums);
  const hits = nums.filter((v) => Math.round(v * 100) === Math.round(target * 100));
  return hits.length === 1 ? nums.findIndex((v) => Math.round(v * 100) === Math.round(target * 100)) : null;
}

// ================================================
// PAGE
// ================================================

export default function Compare() {
  const { reports } = useLoaderData<typeof loader>();
  const withoutId = (id: string) => {
    const rest = reports.filter((r) => r.id !== id);
    return `/app/history/compare?${rest.map((r) => `ids=${encodeURIComponent(r.id)}`).join("&")}`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="mb-6 grid gap-2">
          <Link
            to="/app/history"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
          >
            <ArrowLeft className="size-4" />
            History
          </Link>
          <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em]">Compare</h1>
          <p className="text-sm text-muted-foreground">
            <Trophy className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
            marks the strongest niche on each measure.
          </p>
        </div>

        {reports.length < 2 ? (
          <Card className="grid justify-items-start gap-3 p-6 shadow-card">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">Pick at least two reports</h2>
            <p className="text-sm text-muted-foreground">
              In History, tick 2 or 3 reports and choose Compare.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/app/history">Go to History</Link>
            </Button>
          </Card>
        ) : (
          <Card className="gap-0 overflow-x-auto py-0 shadow-card">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">
                Side-by-side comparison of {reports.map((r) => r.analysis.meta.keyword).join(", ")}
              </caption>
              <colgroup>
                <col className="w-[200px]" />
                {reports.map((r) => (
                  <col key={r.id} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b align-top">
                  <th scope="col" className="p-4 text-left sm:pl-6">
                    <span className="sr-only">Measure</span>
                  </th>
                  {reports.map((r) => (
                    <th key={r.id} scope="col" className="p-4 text-left font-normal">
                      <div className="flex items-start justify-between gap-2">
                        <div className="grid min-w-0 gap-0.5">
                          <Link
                            to={`/app/history/${r.id}`}
                            className="truncate text-base font-semibold hover:text-accent-text hover:underline"
                          >
                            {r.analysis.meta.keyword}
                          </Link>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {countryLabel(r.analysis.meta.country)} ·{" "}
                            <time dateTime={r.createdAt} suppressHydrationWarning>
                              {formatDate(r.createdAt)}
                            </time>
                          </span>
                        </div>
                        {reports.length > 2 && (
                          <Button
                            asChild
                            variant="ghost"
                            size="icon-sm"
                            className="-mt-1 -mr-2 shrink-0 text-muted-foreground"
                          >
                            <Link to={withoutId(r.id)} aria-label={`Remove ${r.analysis.meta.keyword} from comparison`}>
                              <X />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPS.map((group) => (
                <tbody key={group.title}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={reports.length + 1}
                      className="bg-muted/40 px-4 py-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:px-6"
                    >
                      {group.title}
                    </th>
                  </tr>
                  {group.rows.map((row) => {
                    const best = bestIndex(row, reports);
                    return (
                      <tr key={row.label} className="border-b last:border-b-0">
                        <th scope="row" className="px-4 py-3 text-left font-medium sm:pl-6">
                          {row.label}
                          {row.hint && <span className="block text-xs font-normal text-muted-foreground">{row.hint}</span>}
                        </th>
                        {reports.map((r, i) => (
                          <td key={r.id} className={cn("px-4 py-3 tabular-nums", best === i && "bg-secondary/60")}>
                            <span className="inline-flex items-center gap-2">
                              {row.render(r.analysis, r)}
                              {best === i && (
                                <>
                                  <Trophy className="size-3.5 text-accent-text" aria-hidden />
                                  <span className="sr-only">(best)</span>
                                </>
                              )}
                            </span>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </Card>
        )}
      </main>
    </div>
  );
}
