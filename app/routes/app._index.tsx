/**
 * Oraken: Shopify embedded app dashboard
 * React Router + shadcn/ui, themed to the Oraken brand (app/app.css)
 * Author: Javad Gasimli
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ArrowRight, Globe, Info, Loader2, Search, Store } from "lucide-react";
import { authenticate } from "../shopify.server";
import { startAnalysis } from "../services/analyze.server";
import { redactAnalysis, redactNiche } from "../services/redact.server";
import { titleToKeyword } from "../services/productKeyword.server";
import type { ComprehensiveAnalysis, StreamedAnalysis } from "../services/analyze.server";
import { findPreviousRun, getRecentSearches, saveAnalysis } from "../services/history.server";
import { getShopMarket, getTopProducts } from "../services/shop.server";
import { getUsage } from "../services/usage.server";
import { COUNTRIES, DEFAULT_COUNTRY, countryLabel, normalizeCountry } from "~/lib/markets";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { MeshGradient } from "~/components/dashboard/MeshGradient";
import { useVerdictTheme } from "~/components/dashboard/verdictTheme";
import { KeywordChip } from "~/components/dashboard/KeywordChip";
import { AnalysisProgress } from "~/components/dashboard/AnalysisProgress";
import { StoreScanResults } from "~/components/dashboard/StoreScan";
import type { StoreScanData, StoreScanResult } from "~/components/dashboard/StoreScan";
import { FirstRunTour, useFirstRunTour } from "~/components/dashboard/FirstRunTour";
import { verdictSummary } from "~/lib/report";
import { sound } from "~/lib/sound";
import { StreamingResults } from "~/components/dashboard/StreamingResults";
import { RunDiffCard } from "~/components/dashboard/RunDiff";
import { snapshotOf } from "~/lib/diff";
import type { RunSnapshot } from "~/lib/diff";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";

// ================================================
// ROUTE HANDLERS
// ================================================

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [recent, usage] = await Promise.all([getRecentSearches(session.shop, 5), getUsage(session.shop)]);

  // Default market: the one this shop used last, else its home market, else US.
  // The Admin API lookup only runs until the shop has a saved analysis.
  const defaultCountry = recent[0]?.country ?? (await getShopMarket(admin)) ?? DEFAULT_COUNTRY;

  return { recent, usage, defaultCountry };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  const formData = await request.formData();
  if (formData.get("intent") === "store") return analyzeStore(admin, session.shop, formData);

  const keyword = formData.get("keyword") as string;
  const country = normalizeCountry(formData.get("country") as string) ?? DEFAULT_COUNTRY;

  if (!keyword || keyword.trim().length < 2) {
    return { error: "Please enter a valid keyword (at least 2 characters)" };
  }

  const usage = await getUsage(session.shop);
  if (usage && usage.remaining <= 0) {
    return { error: `You've used all ${usage.limit} analyses for this month.`, analysis: null };
  }

  // Looked up before this run is saved, so it's the run before this one.
  const previous = await findPreviousRun(session.shop, keyword.trim(), country).catch(() => null);

  // Return the stages unawaited: React Router streams each promise to the
  // browser as it settles, and <Await> fills in the matching cards.
  const { sources, ...stages } = startAnalysis(keyword.trim(), country);

  // History is best-effort: a failed save shouldn't hide a finished report.
  // The client revalidates (usage count, recent searches) once this settles.
  // Resolves to the saved report's id (for PDF export and share links), or null.
  const saved = stages.report
    .then((analysis) => saveAnalysis(session.shop, analysis))
    .then(
      (id): string | null => id,
      (err) => {
        console.error("Analysis failed or could not be saved:", err);
        return null;
      },
    );

  // The browser gets redacted copies: no score arithmetic, risk points or credit counts.
  // `saved` above keeps the full report.
  const market = stages.market.then(redactNiche);
  const report = stages.report.then(redactAnalysis);
  for (const p of [market, report]) p.catch(() => {});

  return {
    error: null,
    id: crypto.randomUUID(),
    keyword: keyword.trim(),
    country,
    sources,
    stages: { ...stages, market, report },
    saved,
    previous,
  };
};

// ================================================
// ANALYZE MY STORE
// ================================================

const STORE_PRODUCTS = 5;
/** Analyses in flight at once, to stay inside the data sources' rate limits. */
const STORE_CONCURRENCY = 2;

/** Runs a capped number of async jobs at a time; each job's promise settles independently. */
function pool(concurrency: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => {
    if (active >= concurrency) return;
    const job = queue.shift();
    if (job) job();
  };
  return <T,>(fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        active++;
        fn()
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
}

function toStoreResult(analysis: ComprehensiveAnalysis, id: string | null): StoreScanResult {
  const rec = analysis.recommendations;
  return {
    ok: true,
    id,
    action: rec.action,
    riskLevel: rec.riskLevel,
    overall: Math.round(analysis.nicheAnalysis.scores.overall),
    summary: verdictSummary(analysis).slice(rec.action.length + 2),
  };
}

async function analyzeStore(
  admin: Parameters<typeof getTopProducts>[0],
  shop: string,
  formData: FormData,
): Promise<StoreScanData> {
  const country = normalizeCountry(formData.get("country") as string) ?? DEFAULT_COUNTRY;

  const usage = await getUsage(shop);
  if (usage && usage.remaining <= 0) {
    return { intent: "store", error: `You've used all ${usage.limit} analyses for this month.`, country, items: [] };
  }

  const products = await getTopProducts(admin, STORE_PRODUCTS);
  if (products.length === 0) {
    return {
      intent: "store",
      error: "No active products found in your store yet. Add a product, or try one of the example searches.",
      country,
      items: [],
    };
  }

  // Two products can boil down to the same keyword; analyse each keyword once.
  const seen = new Set<string>();
  const unique = products
    .map((p) => ({ ...p, keyword: titleToKeyword(p.title) }))
    .filter((p) => !seen.has(p.keyword) && seen.add(p.keyword));
  const picked = unique.slice(0, usage ? usage.remaining : STORE_PRODUCTS);

  const run = pool(STORE_CONCURRENCY);
  const items = picked.map((p) => ({
    productId: p.id,
    title: p.title,
    keyword: p.keyword,
    unitsSold: p.unitsSold,
    // Streamed to the browser as each one finishes.
    result: run(async (): Promise<StoreScanResult> => {
      try {
        const analysis = await startAnalysis(p.keyword, country).report;
        const id = await saveAnalysis(shop, analysis).catch((err) => {
          console.error("Could not save store analysis:", err);
          return null;
        });
        return toStoreResult(analysis, id);
      } catch (err) {
        console.error(`Store analysis failed for "${p.keyword}":`, err);
        return { ok: false };
      }
    }),
  }));

  const skipped = unique.length - picked.length;
  return {
    intent: "store",
    error: null,
    country,
    rankedBySales: picked.some((p) => p.unitsSold !== null),
    note: skipped > 0 ? `Analyzing ${picked.length} of your top products: that's what's left of this month's allowance.` : null,
    items,
  };
}

// ================================================
// MAIN COMPONENT
// ================================================

type ActionData =
  | { error: string }
  | {
      error: null;
      /** Distinguishes runs, so a new analysis remounts the streamed cards. */
      id: string;
      keyword: string;
      country: string;
      sources: StreamedAnalysis["sources"];
      stages: Omit<StreamedAnalysis, "sources">;
      saved: Promise<string | null>;
      /** Last run of the same keyword + market, for the "Since …" diff. */
      previous: (RunSnapshot & { id: string }) | null;
    };

/** The value of a promise once it settles, without suspending. Undefined until then. */
function useSettled<T>(promise: Promise<T> | undefined): { value?: T; failed: boolean } | undefined {
  const [state, setState] = useState<{ promise: Promise<T>; value?: T; failed: boolean }>();
  useEffect(() => {
    if (!promise) return;
    let live = true;
    promise.then(
      (value) => live && setState({ promise, value, failed: false }),
      () => live && setState({ promise, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [promise]);
  return promise && state?.promise === promise ? state : undefined;
}

export default function Oraken() {
  const { recent, usage, defaultCountry } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<ActionData>();
  const storeFetcher = useFetcher<StoreScanData>({ key: "store-scan" });
  // Which of the two flows the results area shows: the last one started.
  const [mode, setMode] = useState<"single" | "store">("single");
  const tour = useFirstRunTour();
  // History links here with ?keyword=&country= to pre-fill the form; &run=1 also starts the analysis.
  const [params, setParams] = useSearchParams();
  const [keyword, setKeyword] = useState(params.get("keyword") ?? "");
  const [country, setCountry] = useState(normalizeCountry(params.get("country")) ?? defaultCountry);

  const revalidator = useRevalidator();

  const submitting = fetcher.state !== "idle";
  const run = !submitting && fetcher.data && fetcher.data.error === null ? fetcher.data : null;
  const singleError = !submitting && fetcher.data?.error ? fetcher.data.error : null;

  const storeLoading = storeFetcher.state !== "idle";
  const storeData = !storeLoading && storeFetcher.data?.error === null ? storeFetcher.data : undefined;
  const storeError = !storeLoading && storeFetcher.data?.error ? storeFetcher.data.error : null;
  const storeAll = useMemo(
    () => (storeData ? Promise.all(storeData.items.map((i) => i.result)) : undefined),
    [storeData],
  );
  const storeDone = useSettled(storeAll);
  const showStore = mode === "store" && (storeLoading || storeData !== undefined);
  const error = mode === "store" ? storeError : singleError;

  // The request returns as soon as it's accepted; the report keeps streaming after that.
  const market = useSettled(run?.stages.market);
  const report = useSettled(run?.stages.report);
  const saved = useSettled(run?.saved);
  const streaming = run !== null && !report;
  const isLoading = submitting || streaming || storeLoading;
  const reportFailed = report?.failed ?? false;
  // Hero mesh takes the verdict's color once a single-product report lands;
  // it eases back to brand blue while the next analysis runs.
  const verdictTone =
    mode === "single" && !isLoading && report?.value ? report.value.recommendations.action : null;

  // Whole-page theme follows the verdict (tokens in app.css "Verdict page theme").
  useVerdictTheme(verdictTone);
  // Say what failed: the report only fails when neither Google source answered, or scoring itself broke.
  const shoppingStatus = useSettled(run?.sources.shopping);
  const searchStatus = useSettled(run?.sources.search);
  const noMarketData = shoppingStatus?.value?.ok === false && searchStatus?.value?.ok === false;

  // Sound cues on the transitions that matter: the verdict landing, a store scan finishing, a failure.
  useEffect(() => {
    if (verdictTone) sound.reveal(verdictTone);
  }, [verdictTone]);
  useEffect(() => {
    if (storeDone && mode === "store") sound.complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeDone]);
  useEffect(() => {
    if (error || reportFailed) sound.error();
  }, [error, reportFailed]);

  // Usage and recent searches change once the report is saved.
  useEffect(() => {
    if (saved || storeDone) revalidator.revalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, storeDone]);

  const outOfCredits = usage !== null && usage.remaining <= 0;
  const canSubmit = keyword.trim().length >= 2 && !isLoading && !outOfCredits;
  const related = (market?.value?.demand.relatedKeywords ?? []).slice(0, 6);


  const runAnalysis = useCallback(
    (k: string, c: string, opts: { scroll?: boolean } = {}) => {
      const kw = k.trim();
      if (kw.length < 2 || isLoading || outOfCredits) return;
      setKeyword(kw);
      setCountry(c);
      setMode("single");
      sound.start();
      fetcher.submit({ keyword: kw, country: c }, { method: "POST" });
      if (opts.scroll) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }
    },
    [fetcher, isLoading, outOfCredits],
  );

  const analyzeStore = useCallback(() => {
    if (isLoading || outOfCredits) return;
    setMode("store");
    sound.start();
    storeFetcher.submit({ intent: "store", country }, { method: "POST" });
  }, [storeFetcher, isLoading, outOfCredits, country]);

  // ?run=1 (from a saved report's related keyword): start once, then drop the flag
  // so a reload doesn't spend another analysis.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || params.get("run") !== "1") return;
    autoRan.current = true;
    runAnalysis(keyword, country);
    const next = new URLSearchParams(params);
    next.delete("run");
    setParams(next, { replace: true, preventScrollReset: true });
  }, [params, setParams, runAnalysis, keyword, country]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (canSubmit) runAnalysis(keyword, country);
  };

  // Related keywords stay in the market of the report they came from.
  const exploreCountry = (run && normalizeCountry(run.country)) || country;
  const explore = (k: string) => runAnalysis(k, exploreCountry, { scroll: true });
  const chipsDisabled = isLoading || outOfCredits;

  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="grid grid-cols-12 gap-4">
          {/* Search */}
          <Card
            className="hero-surface hero-search relative isolate col-span-12 overflow-hidden"
            data-loading={isLoading || undefined}
            data-verdict={verdictTone?.toLowerCase()}
            aria-labelledby="mo-search-title"
          >
            <MeshGradient tone={verdictTone} />
            <CardContent className="flex flex-col gap-6">
              <div className="grid max-w-[640px] gap-2">
                <p className="text-sm font-semibold tracking-[0.08em] text-white/70 uppercase">Market Analyze Outlook</p>
                <h1
                  id="mo-search-title"
                  className="text-[32px] leading-10 font-bold tracking-[-0.02em] text-balance sm:text-[40px] sm:leading-12"
                >
                  Read the market before you stock it.
                </h1>
                <p className="text-lg text-muted-foreground">
                  Pricing, competition, demand and news for any product, in one report.
                </p>
              </div>

              <form className="grid items-end gap-4 md:grid-cols-[1fr_220px_auto]" onSubmit={handleSubmit}>
                <div className="grid gap-2">
                  <Label htmlFor="keyword">Product or niche</Label>
                  <div className="relative">
                    <Input
                      id="keyword"
                      name="keyword"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="e.g. wireless earbuds, yoga mat"
                      autoComplete="off"
                      aria-describedby="keyword-help"
                      className="peer h-12 pl-11"
                    />
                    <Search
                      className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-white/55 transition-colors peer-focus:text-white"
                      aria-hidden
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="country">Target market</Label>
                  <Select name="country" value={country} onValueChange={setCountry}>
                    <SelectTrigger id="country" className="h-12! w-full">
                      <Globe className="size-4 text-white/55" aria-hidden />
                      {/* Explicit label so SSR shows it before hydration */}
                      <span className="flex-1 text-left">
                        <SelectValue>{countryLabel(country)}</SelectValue>
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" size="lg" disabled={!canSubmit} className="group">
                  {isLoading ? (
                    <>
                      <Loader2 className="size-[18px] animate-spin" aria-hidden />
                      Analyzing…
                    </>
                  ) : (
                    <>
                      Analyze market
                      <ArrowRight
                        className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </>
                  )}
                </Button>
              </form>

              <div className="-mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <p id="keyword-help">Use at least 2 characters, then press Enter to analyze.</p>
                  <span aria-hidden className="text-white/30">
                    or
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={analyzeStore}
                    disabled={chipsDisabled}
                    title="Checks your top 5 products, no typing needed"
                  >
                    <Store aria-hidden />
                    Analyze my store
                  </Button>
                </div>
                {usage && (
                  <p className="tabular-nums" aria-live="polite">
                    {outOfCredits ? (
                      <strong className="font-semibold text-foreground">No analyses left this month</strong>
                    ) : (
                      <>
                        <strong className="font-semibold text-foreground">{usage.remaining}</strong> of {usage.limit}{" "}
                        analyses left this month
                      </>
                    )}{" "}
                    ·{" "}
                    <Link to="/app/settings#plan" className="font-medium text-accent-text hover:underline">
                      {outOfCredits ? "Upgrade" : "Manage plan"}
                    </Link>
                  </p>
                )}
              </div>

              {(recent.length > 0 || related.length > 0) && (
                <div className="-mt-2 grid gap-2">
                  {related.length > 0 && (
                    <SuggestionRow label="Related">
                      {related.map((k) => (
                        <KeywordChip key={k} onClick={() => explore(k)} disabled={chipsDisabled} title={`Analyze "${k}"`}>
                          {k}
                        </KeywordChip>
                      ))}
                    </SuggestionRow>
                  )}
                  {recent.length > 0 && (
                    <SuggestionRow label="Recent">
                      {recent.map((r) => (
                        <KeywordChip
                          key={`${r.keyword}|${r.country}`}
                          onClick={() => runAnalysis(r.keyword, r.country)}
                          disabled={chipsDisabled}
                          title={`Analyze "${r.keyword}" in ${countryLabel(r.country)}`}
                        >
                          {r.keyword}{" "}
                          <span className="font-medium text-muted-foreground">({r.country.toUpperCase()})</span>
                        </KeywordChip>
                      ))}
                    </SuggestionRow>
                  )}
                </div>
              )}

              {error && (
                <Alert variant="info" role="alert">
                  <Info />
                  <AlertTitle>{error}</AlertTitle>
                </Alert>
              )}
            </CardContent>
          </Card>

          {(submitting || streaming) && <AnalysisProgress keyword={run?.keyword ?? keyword.trim()} sources={run?.sources} />}

          {reportFailed && (
            <Alert variant="info" role="alert" className="col-span-12">
              <Info />
              <AlertTitle>
                {noMarketData
                  ? "Google Shopping and Google Search didn’t respond, so there’s nothing to score yet."
                  : "We couldn’t work out a verdict for this run."}
              </AlertTitle>
              <AlertDescription>
                Try again in a few minutes.{usage && " This run didn’t count toward your monthly analyses."}
              </AlertDescription>
            </Alert>
          )}

          {showStore && !submitting && !run && (
            <StoreScanResults
              data={storeData}
              pendingCount={5}
              onOpenKeyword={(k, c) => runAnalysis(k, c, { scroll: true })}
            />
          )}

          {run?.previous && report?.value && (
            <RunDiffCard
              previous={run.previous}
              previousId={run.previous.id}
              current={snapshotOf(report.value, report.value.meta.analyzedAt)}
            />
          )}

          {(submitting || run) && (
            <StreamingResults
              key={submitting ? "pending" : run!.id}
              stages={submitting ? undefined : run!.stages}
              analysisId={saved ? (saved.value ?? null) : undefined}
              onExplore={explore}
              exploreDisabled={chipsDisabled}
            />
          )}
        </div>
      </main>
      <FirstRunTour open={tour.open} onClose={tour.close} />
    </div>
  );
}

function SuggestionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-16 text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
