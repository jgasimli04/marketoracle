/**
 * "Analyze my store": one row per top product, each filling in as its analysis finishes.
 */
import { Suspense } from "react";
import { Await, Link } from "react-router";
import { ArrowRight, Store } from "lucide-react";
import { ScoreRing } from "~/components/brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { countryLabel } from "~/lib/markets";
import type { RiskLevel, Verdict } from "~/services/history.server";
import { VerdictBadge } from "./history";

export type StoreScanResult =
  | { ok: true; id: string | null; action: Verdict; riskLevel: RiskLevel; overall: number; summary: string }
  | { ok: false };

export interface StoreScanItem {
  productId: string;
  title: string;
  keyword: string;
  unitsSold: number | null;
  result: Promise<StoreScanResult>;
}

export type StoreScanData =
  | { intent: "store"; error: string; country: string; items: [] }
  | {
      intent: "store";
      error: null;
      country: string;
      /** True when products were ranked by recent sales, false when by recent updates. */
      rankedBySales: boolean;
      note: string | null;
      items: StoreScanItem[];
    };

export function StoreScanResults({
  data,
  pendingCount,
  onOpenKeyword,
}: {
  /** Undefined while the product list is still loading. */
  data?: Extract<StoreScanData, { error: null }>;
  pendingCount: number;
  /** Re-runs a keyword in the main search (used when a report couldn't be saved). */
  onOpenKeyword: (keyword: string, country: string) => void;
}) {
  return (
    <Card className="col-span-12 shadow-card" aria-labelledby="mo-store-title" aria-busy={!data}>
      <CardHeader>
        <CardTitle id="mo-store-title" className="flex items-center gap-2 text-lg">
          <Store className="size-5 text-accent-text" aria-hidden />
          Your store at a glance
        </CardTitle>
        <CardDescription>
          {!data
            ? "Finding your top products…"
            : `${data.rankedBySales ? "Your best sellers from recent orders" : "Your most recently updated products"}, checked against the ${countryLabel(data.country)} market. Each one is saved to History.`}
        </CardDescription>
        {data?.note && <p className="text-sm text-muted-foreground">{data.note}</p>}
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {data
            ? data.items.map((item) => (
                <li key={item.productId} className="grid items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[1fr_auto]">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" title={item.title}>
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Searched as <span className="font-medium text-foreground">“{item.keyword}”</span>
                      {item.unitsSold !== null && (
                        <span className="tabular-nums"> · {item.unitsSold.toLocaleString("en-US")} sold recently</span>
                      )}
                    </p>
                  </div>
                  <Suspense fallback={<RowPending />}>
                    <Await resolve={item.result} errorElement={<RowFailed />}>
                      {(r) =>
                        r.ok ? (
                          <RowResult result={r} onRetry={() => onOpenKeyword(item.keyword, data.country)} />
                        ) : (
                          <RowFailed onRetry={() => onOpenKeyword(item.keyword, data.country)} />
                        )
                      }
                    </Await>
                  </Suspense>
                  <Suspense fallback={null}>
                    <Await resolve={item.result} errorElement={<></>}>
                      {(r) =>
                        r.ok ? <p className="text-xs text-muted-foreground sm:col-span-2">{r.summary}</p> : null
                      }
                    </Await>
                  </Suspense>
                </li>
              ))
            : Array.from({ length: pendingCount }, (_, i) => (
                <li key={i} className="flex items-center justify-between gap-4 py-3">
                  <div className="grid flex-1 gap-1.5">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <RowPending />
                </li>
              ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function RowPending() {
  return (
    <div className="flex items-center gap-3" role="status">
      <Skeleton className="h-6 w-20 rounded-full" />
      <Skeleton className="size-10 rounded-full" />
      <span className="sr-only">Analyzing</span>
    </div>
  );
}

function RowResult({
  result,
  onRetry,
}: {
  result: Extract<StoreScanResult, { ok: true }>;
  onRetry: () => void;
}) {
  return (
    <div className="fade-up flex items-center gap-3">
      <VerdictBadge action={result.action} />
      <ScoreRing value={result.overall} size={40} stroke={4} label="Overall score" />
      {result.id ? (
        <Link
          to={`/app/history/${result.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-accent-text hover:underline"
        >
          Open report <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : (
        <button type="button" onClick={onRetry} className="text-sm font-medium text-accent-text hover:underline">
          Run again
        </button>
      )}
    </div>
  );
}

function RowFailed({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      Couldn’t analyze this one.
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium text-accent-text hover:underline">
          Try again
        </button>
      )}
    </div>
  );
}
