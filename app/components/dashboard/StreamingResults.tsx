/**
 * Live analysis report. Same bento layout as <Results>, but every card is wrapped
 * in <Await> on the stage that feeds it, so scores show as soon as Serper answers
 * and news, forecast and the verdict fill in afterwards. Until then each card is
 * a skeleton shaped like the real one, so nothing jumps when data lands.
 */
import { Suspense } from "react";
import type { ReactNode } from "react";
import { Await } from "react-router";
import { Info } from "lucide-react";
import type { NewsInsights, StreamedAnalysis } from "~/services/analyze.server";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Card, CardContent } from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import {
  AlertsSection,
  CompetitionSection,
  DemandSection,
  ExploreSection,
  FactorsSection,
  ForecastCard,
  PriceSection,
  RecommendationCards,
  ReportMeta,
  SENTIMENT_TILE,
  ScoreGrid,
  Section,
  NewsSentimentSection,
  SentimentTile,
  TopProductsSection,
  VerdictCard,
} from "./Results";
import { ReportViewToggle } from "./reportView";
import { ListingKitSection } from "./ListingKit";
import { ReportActions } from "./ReportActions";

export type StreamedStages = Omit<StreamedAnalysis, "sources">;

export function StreamingResults({
  stages,
  analysisId,
  onExplore,
  exploreDisabled,
}: {
  /** Absent while the request is still being accepted: everything renders as a skeleton. */
  stages?: StreamedStages;
  /** Id of the saved report: undefined while saving, null if the save failed. */
  analysisId?: string | null;
  onExplore?: (keyword: string) => void;
  exploreDisabled?: boolean;
}) {
  if (!stages) return <ReportSkeleton />;
  const { market, news, forecast, report } = stages;
  // Market (and everything built on it) only fails when neither Google source answered.
  const noMarket = "Google Shopping and Google Search didn’t respond.";

  return (
    <>
      <ReportViewToggle>
        <Stage resolve={report} fallback={null}>
          {(a) => <ReportActions analysis={a} analysisId={analysisId} />}
        </Stage>
      </ReportViewToggle>
      <Stage resolve={report} fallback={<VerdictSkeleton />} label="Verdict" reason={noMarket} className="lg:col-span-8">
        {(a) => <VerdictCard analysis={a} />}
      </Stage>

      <Stage
        resolve={forecast}
        fallback={<SectionSkeleton title="7-day price forecast" className="lg:col-span-4" body={<ForecastBody />} />}
        label="7-day price forecast"
        reason={noMarket}
        className="lg:col-span-4"
      >
        {/* forecast is built from market, so market has already settled here */}
        {(p) => <Await resolve={market}>{(niche) => <ForecastCard predictions={p} niche={niche} />}</Await>}
      </Stage>

      <Stage
        resolve={market}
        fallback={<SectionSkeleton title="Market health" className="lg:col-span-12" body={<ScoresBody />} />}
        label="Market health"
        reason={noMarket}
        className="lg:col-span-12"
      >
        {(niche) => (
          <Section title="Market health" className="lg:col-span-12">
            <ScoreGrid
              scores={niche.scores}
              explain={niche.explain}
              sentiment={
                <Suspense fallback={<TileSkeleton {...SENTIMENT_TILE} />}>
                  <Await resolve={news} errorElement={<TileSkeleton {...SENTIMENT_TILE} still />}>
                    {(n) => <SentimentTile sentiment={n.sentimentAnalysis} unavailable={!n.sources.news.ok} />}
                  </Await>
                </Suspense>
              }
            />
          </Section>
        )}
      </Stage>

      <Stage
        resolve={market}
        fallback={<SectionSkeleton title="Price intelligence" className="lg:col-span-7" body={<PriceBody />} />}
        label="Price intelligence"
        reason="Google Shopping didn’t respond."
        className="lg:col-span-7"
      >
        {(niche) => <PriceSection niche={niche} />}
      </Stage>

      <Stage
        resolve={market}
        fallback={<SectionSkeleton title="Demand signals" className="lg:col-span-5" body={<DemandBody />} />}
        label="Demand signals"
        reason="Google Search didn’t respond."
        className="lg:col-span-5"
      >
        {(niche) => <DemandSection niche={niche} />}
      </Stage>

      <Stage
        resolve={market}
        fallback={<SectionSkeleton title="Competition" className="lg:col-span-7" body={<CompetitionBody />} />}
        label="Competition"
        reason="Google Shopping didn’t respond."
        className="lg:col-span-7"
      >
        {(niche) => <CompetitionSection niche={niche} />}
      </Stage>

      <Stage
        resolve={news}
        fallback={<SectionSkeleton title="News sentiment" className="lg:col-span-5" body={<SentimentBody />} />}
        label="News sentiment"
        reason="NewsData didn’t respond."
        className="lg:col-span-5"
      >
        {(n: NewsInsights) => (
          <Await resolve={market}>
            {(niche) => (
              <NewsSentimentSection sentiment={n.sentimentAnalysis} keyword={niche.meta.keyword} check={n.sources.news} />
            )}
          </Await>
        )}
      </Stage>

      {/* Alerts and factors only exist for some keywords, so they have no
          placeholder; they sit below everything that's already on screen. */}
      <Stage resolve={news} fallback={null}>
        {(n) => <AlertsSection alerts={n.regulatoryAlerts} check={n.sources.alerts} />}
      </Stage>

      <Stage resolve={forecast} fallback={null}>
        {(p) => <FactorsSection factors={p.factors} />}
      </Stage>

      <Stage resolve={report} fallback={<RecommendationSkeletons />}>
        {(a) => <RecommendationCards recommendations={a.recommendations} />}
      </Stage>

      <Stage resolve={market} fallback={null}>
        {(niche) => (
          // Copyable as soon as market data lands; the brief gains its verdict line when the report does.
          <Suspense fallback={<ListingKitSection niche={niche} />}>
            <Await resolve={report} errorElement={<ListingKitSection niche={niche} />}>
              {(a) => <ListingKitSection niche={niche} report={a} />}
            </Await>
          </Suspense>
        )}
      </Stage>

      <Stage resolve={market} fallback={null}>
        {(niche) => <ExploreSection niche={niche} onExplore={onExplore} exploreDisabled={exploreDisabled} />}
      </Stage>

      <Stage
        resolve={market}
        fallback={<SectionSkeleton title="Top products by reviews" className="lg:col-span-12" body={<TableBody rows={5} />} />}
      >
        {(niche) => <TopProductsSection products={niche.topProducts} />}
      </Stage>

      <Stage resolve={report} fallback={null}>
        {(a) => <ReportMeta meta={a.meta} />}
      </Stage>
    </>
  );
}

/** Suspense + Await with a card-shaped error state, so one failed stage doesn't blank the report. */
function Stage<T>({
  resolve,
  fallback,
  label,
  reason,
  className,
  children,
}: {
  resolve: Promise<T>;
  fallback: ReactNode;
  /** Names the card in the error state. Without it, a failure renders nothing. */
  label?: string;
  /** What failed, in one sentence, e.g. "NewsData didn’t respond." */
  reason?: string;
  className?: string;
  children: (value: T) => ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <Await
        resolve={resolve}
        errorElement={label ? <StageError label={label} reason={reason} className={className} /> : null}
      >
        {children}
      </Await>
    </Suspense>
  );
}

function StageError({ label, reason, className }: { label: string; reason?: string; className?: string }) {
  return (
    <Card className={cn("col-span-12 shadow-card", className)}>
      <CardContent>
        <Alert variant="info">
          <Info />
          <AlertTitle>{label} unavailable right now.</AlertTitle>
          <AlertDescription>{reason ? `${reason} ` : ""}Run the analysis again in a few minutes.</AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}

// ================================================
// SKELETONS — mirror the real cards in Results.tsx
// ================================================

/** Shown before the request is accepted, when there are no stage promises yet. */
export function ReportSkeleton() {
  return (
    <>
      <VerdictSkeleton />
      <SectionSkeleton title="7-day price forecast" className="lg:col-span-4" body={<ForecastBody />} />
      <SectionSkeleton title="Market health" className="lg:col-span-12" body={<ScoresBody />} />
      <SectionSkeleton title="Price intelligence" className="lg:col-span-7" body={<PriceBody />} />
      <SectionSkeleton title="Demand signals" className="lg:col-span-5" body={<DemandBody />} />
      <SectionSkeleton title="Competition" className="lg:col-span-7" body={<CompetitionBody />} />
      <SectionSkeleton title="News sentiment" className="lg:col-span-5" body={<SentimentBody />} />
      <RecommendationSkeletons />
      <SectionSkeleton title="Top products by reviews" className="lg:col-span-12" body={<TableBody rows={5} />} />
    </>
  );
}

function VerdictSkeleton() {
  return (
    <Card className="hero-surface col-span-12 overflow-hidden lg:col-span-8" aria-busy>
      <CardContent className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
        <div className="grid gap-3">
          <div className="flex gap-2">
            <Skeleton className="h-[22px] w-14 rounded-full" />
            <Skeleton className="h-[22px] w-20 rounded-full" />
          </div>
          <Skeleton className="h-9 w-4/5 max-w-[420px]" />
          <Lines count={3} />
        </div>
        <div className="grid justify-items-center gap-2">
          <Skeleton className="size-32 rounded-full" />
          <span className="text-xs font-medium text-muted-foreground">Overall score</span>
        </div>
      </CardContent>
    </Card>
  );
}

/** Keeps the real title so the page reads as a report from the first frame. */
function SectionSkeleton({ title, className, body }: { title: string; className?: string; body: ReactNode }) {
  return (
    <Section title={title} className={cn("[animation:none]", className)}>
      <div className="flex flex-col gap-4" aria-busy aria-label={`Loading ${title.toLowerCase()}`}>
        {body}
      </div>
    </Section>
  );
}

function RecommendationSkeletons() {
  return (
    <>
      <SectionSkeleton title="Risk factors" className="lg:col-span-4" body={<Lines count={3} bullets />} />
      <SectionSkeleton title="Opportunities" className="lg:col-span-4" body={<Lines count={3} bullets />} />
      <SectionSkeleton title="Next steps" className="bg-secondary lg:col-span-4" body={<Lines count={3} bullets />} />
    </>
  );
}

function TileSkeleton({ title, hint, still }: { title: string; hint: string; still?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md bg-secondary px-2 py-4 text-center">
      <Skeleton className={cn("size-[72px] rounded-full", still && "animate-none")} />
      <span className="text-sm font-semibold">{title}</span>
      <span className="text-xs font-medium text-muted-foreground">{still ? "Unavailable" : hint}</span>
    </div>
  );
}

// ---- bodies ----

function Lines({ count, bullets }: { count: number; bullets?: boolean }) {
  const widths = ["w-11/12", "w-4/5", "w-3/5", "w-5/6", "w-2/3"];
  return (
    <div className="flex flex-col gap-2.5">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          {bullets && <Skeleton className="size-[18px] flex-none rounded-full" />}
          <Skeleton className={cn("h-4", widths[i % widths.length])} />
        </div>
      ))}
    </div>
  );
}

function StatsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  );
}

function ForecastBody() {
  return (
    <>
      <Skeleton className="h-9 w-28" />
      <Skeleton className="h-4 w-40" />
      <Separator />
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="grid gap-1.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
    </>
  );
}

function ScoresBody() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex flex-col items-center gap-2 rounded-md bg-secondary px-2 py-4">
          <Skeleton className="size-[72px] rounded-full" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

function PriceBody() {
  return (
    <>
      <StatsSkeleton count={3} />
      <Separator />
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-[220px] w-full rounded-lg" />
    </>
  );
}

function DemandBody() {
  return (
    <>
      <StatsSkeleton count={3} />
      <div className="flex flex-wrap gap-2">
        {["w-24", "w-32", "w-20"].map((w) => (
          <Skeleton key={w} className={cn("h-[22px] rounded-full", w)} />
        ))}
      </div>
      <Separator />
      <Skeleton className="h-3 w-56" />
      <Lines count={5} bullets />
    </>
  );
}

function CompetitionBody() {
  return (
    <>
      <StatsSkeleton count={4} />
      <TableBody rows={5} />
    </>
  );
}

function SentimentBody() {
  return (
    <>
      <StatsSkeleton count={2} />
      <div className="grid gap-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex gap-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
      <Separator />
      <Skeleton className="h-3 w-28" />
      <Lines count={3} bullets />
    </>
  );
}

function TableBody({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col">
      <div className="flex gap-4 border-b py-2.5">
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="ml-auto h-3.5 w-16" />
        <Skeleton className="h-3.5 w-1/4" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b py-3 last:border-b-0">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="ml-auto h-4 w-10" />
          <Skeleton className="h-1.5 w-1/4 rounded-full" />
        </div>
      ))}
    </div>
  );
}
