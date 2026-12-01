/**
 * MarketOracle analysis report — bento layout on shadcn/ui, Oraken brand.
 * Rendered by app/routes/app._index.tsx once an analysis completes.
 */
import { createContext, useContext, useId, useState } from "react";
import type { ReactNode } from "react";
import { ChartLine, Database, ExternalLink, Info, Newspaper, Store, X } from "lucide-react";
import type { ComprehensiveAnalysis } from "~/services/analyze.server";
import { BrandChart, Delta, ScoreRing } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";
import { Separator } from "~/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import {
  FORECAST_MIN_DAYS,
  dataConfidence,
  dataConfidenceSentence,
  priceRange,
  reviewHurdle,
  verdictSummary,
  missingSourceNotices,
  reportSources,
} from "~/lib/report";
import type { ScoreExplanation, SourceCheck } from "~/lib/report";
import { cn } from "~/lib/utils";
import { KeywordChip } from "./KeywordChip";
import { PriceHistogram, ScoreRadar, SellerShareBar, TrendSparklines } from "./charts";
import { ReportViewToggle, useDetailedView, useReadOnly } from "./reportView";
import { ListingKitSection } from "./ListingKit";
import { ReportActions, TrackButton } from "./ReportActions";
import { Disclaimer, MissingSources, SourceLine, SourcesSummary } from "./Sources";

type Analysis = ComprehensiveAnalysis;

const fmt = (n: number) => n.toLocaleString("en-US");
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

// ================================================
// RESULTS
// ================================================

export function Results({
  analysis,
  analysisId,
  shareUrl,
  onExplore,
  exploreDisabled,
}: {
  analysis: Analysis;
  /** Saved report id; enables PDF export and share links. */
  analysisId?: string | null;
  /** The report's live share link, if it has one. */
  shareUrl?: string | null;
  /** Re-run the analysis on a related keyword. Without it, keywords render as plain badges. */
  onExplore?: (keyword: string) => void;
  exploreDisabled?: boolean;
}) {
  const { nicheAnalysis: niche, predictions, recommendations, sentimentAnalysis, regulatoryAlerts, meta } =
    analysis;
  const sources = reportSources(meta);
  return (
    <>
      <ReportViewToggle>
        <ReportActions analysis={analysis} analysisId={analysisId} shareUrl={shareUrl} />
      </ReportViewToggle>
      <VerdictCard analysis={analysis} />
      <ForecastCard predictions={predictions} niche={niche} />

      <Section title="Market health" className="lg:col-span-12">
        <ScoreGrid
          scores={niche.scores}
          explain={niche.explain}
          sentiment={<SentimentTile sentiment={sentimentAnalysis} unavailable={!sources.news.ok} />}
        />
      </Section>

      <PriceSection niche={niche} check={sources.shopping} />

      <DemandSection niche={niche} check={sources.search} />

      <CompetitionSection niche={niche} check={sources.shopping} />

      <NewsSentimentSection sentiment={sentimentAnalysis} keyword={meta.keyword} check={sources.news} />

      <AlertsSection alerts={regulatoryAlerts} check={sources.alerts} />

      <FactorsSection factors={predictions.factors} />

      <RecommendationCards recommendations={recommendations} />

      <ListingKitSection niche={niche} report={analysis} />

      <ExploreSection niche={niche} onExplore={onExplore} exploreDisabled={exploreDisabled} />

      <TopProductsSection products={niche.topProducts} />

      <ReportMeta meta={meta} />
    </>
  );
}

// ================================================
// SECTIONS (shared with StreamingResults)
// ================================================

export function AlertsSection({ alerts, check }: { alerts: Analysis["regulatoryAlerts"]; check?: SourceCheck }) {
  if (!alerts.hasActiveAlerts) return null;
  return (
    <Section
      title="Active alerts"
      className="lg:col-span-12"
      action={<Badge className="tabular-nums">{alerts.alertCount}</Badge>}
    >
      <RegulatoryAlerts alerts={alerts} />
      <SourceLine sources={[{ key: "alerts", check }]} />
    </Section>
  );
}

/** Reports that don't record their Google checks count them as answered at the time of analysis. */
const nicheCheck = (niche: Analysis["nicheAnalysis"], key: "shopping" | "search"): SourceCheck =>
  niche.meta.sources?.[key] ?? { ok: true, checkedAt: niche.meta.analyzedAt };

type NicheSectionProps = { niche: Analysis["nicheAnalysis"]; check?: SourceCheck };

export function PriceSection({ niche, check = nicheCheck(niche, "shopping") }: NicheSectionProps) {
  if (!check.ok) {
    return (
      <EmptyLine title="Price intelligence" icon={<Info />} className="lg:col-span-7">
        Prices unavailable right now: Google Shopping didn’t respond. Run the analysis again to fill this in.
      </EmptyLine>
    );
  }
  return (
    <Section title="Price intelligence" className="lg:col-span-7">
      <PriceIntelligence pricing={niche.pricing} />
      <SourceLine sources={[{ key: "shopping", check }]} />
    </Section>
  );
}

export function DemandSection({ niche, check = nicheCheck(niche, "search") }: NicheSectionProps) {
  if (!check.ok) {
    return (
      <EmptyLine title="Demand signals" icon={<Info />} className="lg:col-span-5">
        Search demand unavailable right now: Google Search didn’t respond, so the demand score reads lower than it is.
      </EmptyLine>
    );
  }
  return (
    <Section title="Demand signals" className="lg:col-span-5">
      <DemandSignals demand={niche.demand} />
      <SourceLine sources={[{ key: "search", check }]} />
    </Section>
  );
}

export function CompetitionSection({ niche, check = nicheCheck(niche, "shopping") }: NicheSectionProps) {
  if (!check.ok) {
    return (
      <EmptyLine title="Competition" icon={<Info />} className="lg:col-span-7">
        Seller data unavailable right now: Google Shopping didn’t respond.
      </EmptyLine>
    );
  }
  return (
    <Section title="Competition" className="lg:col-span-7">
      <CompetitionBreakdown competition={niche.competition} />
      <SourceLine sources={[{ key: "shopping", check, what: "Listings" }]} />
    </Section>
  );
}

export function FactorsSection({ factors }: { factors: Analysis["predictions"]["factors"] }) {
  if (factors.length === 0) return null;
  return (
    <Section title="Price factors" className="lg:col-span-12">
      <FactorAnalysis factors={factors} />
    </Section>
  );
}

export function RecommendationCards({ recommendations }: { recommendations: Analysis["recommendations"] }) {
  return (
    <>
      {recommendations.warnings.length > 0 && (
        <Section title="Risk factors" className="lg:col-span-4">
          <BulletList items={recommendations.warnings} />
        </Section>
      )}
      {recommendations.opportunities.length > 0 && (
        <Section title="Opportunities" className="lg:col-span-4">
          <BulletList items={recommendations.opportunities} />
        </Section>
      )}
      <Section title="Next steps" className="bg-secondary lg:col-span-4">
        <ol className="flex flex-col gap-2.5">
          {recommendations.nextSteps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="grid size-[22px] flex-none place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

export function ExploreSection({
  niche,
  onExplore,
  exploreDisabled,
}: {
  niche: Analysis["nicheAnalysis"];
  onExplore?: (keyword: string) => void;
  exploreDisabled?: boolean;
}) {
  const underserved = niche.opportunities?.underservedNiches ?? [];
  const related = niche.demand.relatedKeywords.filter((k) => !underserved.includes(k)).slice(0, 10);
  if (underserved.length === 0 && related.length === 0) return null;
  return (
    <Section title="Explore next" className="lg:col-span-12">
      <ExploreNext underserved={underserved} related={related} onExplore={onExplore} disabled={exploreDisabled} />
    </Section>
  );
}

export function TopProductsSection({ products }: { products: Analysis["nicheAnalysis"]["topProducts"] }) {
  if (products.length === 0) return null;
  return (
    <Section title="Top products by reviews" className="lg:col-span-12">
      {products.some((p) => p.link) && <Caption>Select a product to check its listing yourself.</Caption>}
      <TopProducts products={products} />
    </Section>
  );
}

export function NewsSentimentSection({
  sentiment,
  keyword,
  check,
}: {
  sentiment: Analysis["sentimentAnalysis"];
  keyword: string;
  /** Missing on reports saved before checks were recorded. */
  check?: SourceCheck;
}) {
  if (check && !check.ok) {
    return (
      <EmptyLine title="News sentiment" icon={<Newspaper />} className="lg:col-span-5">
        News unavailable right now: NewsData didn’t respond, so the verdict is based on prices and demand only.
      </EmptyLine>
    );
  }
  if (articleCount(sentiment) === 0) {
    return (
      <EmptyLine title="News sentiment" icon={<Newspaper />} className="lg:col-span-5">
        No news coverage of “{keyword}” in the last 24 hours, so there’s no sentiment to score.
      </EmptyLine>
    );
  }
  return (
    <Section title="News sentiment" className="lg:col-span-5">
      <SentimentAnalysis sentiment={sentiment} />
      <SourceLine sources={[{ key: "news", check }]} />
    </Section>
  );
}

const articleCount = (s: Analysis["sentimentAnalysis"]) =>
  s.distribution.positive + s.distribution.neutral + s.distribution.negative;

/** Stands in for a section that has no data yet: one muted line instead of an empty card. */
export function EmptyLine({
  title,
  icon,
  className,
  action,
  children,
}: {
  title: string;
  icon: ReactNode;
  className?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      className={cn("fade-up col-span-12 min-w-0 self-start border-dashed bg-transparent py-4 shadow-none", className)}
    >
      <CardContent className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground [&>svg]:size-4 [&>svg]:flex-none">
        {icon}
        <h2 className="font-semibold text-foreground">{title}</h2>
        <p className="min-w-0 flex-1 basis-56">{children}</p>
        {action}
      </CardContent>
    </Card>
  );
}

export function ReportMeta({ meta }: { meta: Analysis["meta"] }) {
  return (
    <div className="col-span-12 mt-2 grid gap-1.5 tabular-nums">
      <SourcesSummary sources={reportSources(meta)} />
      <p className="text-xs text-muted-foreground">
        Completed in {fmt(meta.processingTime)} ms · {fmt(meta.dataQuality.serperDataPoints)} product data points ·{" "}
        {fmt(meta.dataQuality.newsArticles)} news articles · {fmt(meta.dataQuality.historicalDays)} days of history
      </p>
      <Disclaimer>
        Signals, not guarantees: scores and verdicts summarize public data at the time of analysis and can’t promise
        sales.
      </Disclaimer>
    </div>
  );
}

// ================================================
// SHARED PIECES
// ================================================

export function Section({
  title,
  className,
  action,
  children,
}: {
  title: string;
  className?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className={cn("fade-up col-span-12 min-w-0 gap-4 shadow-card", className)}>
      <CardHeader>
        <CardTitle className="text-xl tracking-[-0.01em]">
          <h2>{title}</h2>
        </CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-4">{children}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-medium tracking-[0.01em] text-muted-foreground">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-2xl font-bold tracking-[-0.01em] tabular-nums">{value}</span>
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  );
}

export function Caption({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium tracking-[0.01em] text-muted-foreground">{children}</p>;
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item, i) => (
        <li
          key={i}
          className="relative pl-5 text-sm before:absolute before:top-[7px] before:left-0.5 before:size-1.5 before:rounded-full before:bg-sky"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

/** One click on any of these runs a real analysis. */
export const EXAMPLE_SEARCHES = ["posture corrector", "dog cooling mat", "magnetic phone mount"];

export function EmptyState({
  onTry,
  onAnalyzeStore,
  onShowTour,
  disabled,
}: {
  onTry: (keyword: string) => void;
  onAnalyzeStore: () => void;
  onShowTour: () => void;
  disabled?: boolean;
}) {
  return (
    <Card className="col-span-12 shadow-card">
      <CardContent className="grid items-center gap-6 sm:grid-cols-[160px_1fr]">
        <div className="bg-pattern h-24 rounded-xl sm:h-40" aria-hidden />
        <div className="grid gap-4">
          <div className="grid gap-2">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">No report yet</h2>
            <p className="max-w-[520px] text-sm text-muted-foreground">
              Enter a product or niche above. MarketOracle checks prices, sellers, search demand and recent news, then
              gives you a clear signal: enter, wait or avoid.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Try:</span>
            {EXAMPLE_SEARCHES.map((k) => (
              <KeywordChip key={k} onClick={() => onTry(k)} disabled={disabled} title={`Analyze "${k}"`}>
                {k}
              </KeywordChip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="outline" onClick={onAnalyzeStore} disabled={disabled}>
              <Store aria-hidden />
              Analyze my store
            </Button>
            <span className="text-xs text-muted-foreground">Checks your top 5 products, no typing needed.</span>
            <Button variant="link" size="sm" className="px-0 sm:ml-auto" onClick={onShowTour}>
              How it works
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ================================================
// VERDICT + FORECAST
// ================================================

const ACTION_DIR: Record<Analysis["recommendations"]["action"], Direction> = {
  ENTER: "strong-up",
  WAIT: "flat",
  AVOID: "down",
};

export function VerdictCard({ analysis }: { analysis: Analysis }) {
  const { recommendations: rec, meta } = analysis;
  // "WAIT: demand is solid but … Test at $24 before stocking." Split so the action word can be emphasised.
  const summary = verdictSummary(analysis);
  const sentence = summary.slice(rec.action.length + 2);
  const data = dataConfidence(analysis);
  const detailed = useDetailedView();
  return (
    <Card className="hero-surface fade-up col-span-12 overflow-hidden lg:col-span-8">
      <CardContent className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
        <div className="grid gap-3">
          <h2 className="text-2xl leading-8 font-bold tracking-[-0.01em] text-balance">
            <span className="mr-2 inline-flex items-center gap-1.5 align-[-2px]">
              <Delta dir={ACTION_DIR[rec.action]} size={22} />
              {rec.action}:
            </span>
            {sentence}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <strong className="font-semibold text-white">“{meta.keyword}”</strong>
            <Badge variant="outline">{titleCase(rec.riskLevel)} risk</Badge>
            <Badge variant={data.level === "Low" ? "outline" : "signal"}>{data.level} data confidence</Badge>
          </p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
            <Database className="size-4 flex-none" aria-hidden />
            {dataConfidenceSentence(data)}
          </p>
          <MissingSources notices={missingSourceNotices(reportSources(meta))} />
          {detailed && (
            <TrendSparklines history={analysis.history} currency={analysis.nicheAnalysis.pricing.currency} />
          )}
          {rec.reasoning.length > 0 && (
            <details className="group text-sm">
              <summary className="w-fit cursor-pointer font-medium text-muted-foreground hover:text-white">
                Why this verdict
              </summary>
              <div className="mt-2">
                <BulletList items={rec.reasoning} />
              </div>
            </details>
          )}
          <Disclaimer />
        </div>
        {detailed ? (
          <div className="grid justify-items-center gap-1">
            <ScoreRadar niche={analysis.nicheAnalysis} />
            <span className="text-xs font-medium text-muted-foreground">Overall score, with the four scores behind it</span>
          </div>
        ) : (
          <div className="grid justify-items-center gap-2">
            <ScoreRing value={analysis.nicheAnalysis.scores.overall} size={128} stroke={10} label="Overall score" />
            <span className="text-xs font-medium text-muted-foreground">Overall score</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const TREND_DIR: Record<Analysis["predictions"]["priceTrend"], Direction> = {
  RISING: "up",
  STABLE: "flat",
  FALLING: "down",
};

export function ForecastCard({
  predictions,
  niche,
}: {
  predictions: Analysis["predictions"];
  niche: Analysis["nicheAnalysis"];
}) {
  const days = predictions.historyDays;
  const locked = predictions.predictedPrice7d === null || (days !== undefined && days < FORECAST_MIN_DAYS);
  if (locked) return <ForecastLocked days={days ?? 0} keyword={niche.meta.keyword} country={niche.meta.country} />;

  const currency = niche.pricing.currency;
  const pct = predictions.priceChangePercent;
  const conf = Math.round(predictions.confidence * 100);
  return (
    <Section title="7-day price forecast" className="lg:col-span-4">
      <p className="text-[32px] leading-9 font-bold tracking-[-0.01em] tabular-nums">
        {pct !== null ? (
          <Delta dir={TREND_DIR[predictions.priceTrend]} size={22}>
            {pct > 0 ? "+" : pct < 0 ? "−" : ""}
            {Math.abs(pct)}%
          </Delta>
        ) : (
          <span className="text-muted-foreground">Not enough data</span>
        )}
      </p>
      {predictions.predictedPrice7d !== null && (
        <p className="text-sm text-muted-foreground tabular-nums">
          Predicted average: {currency}
          {predictions.predictedPrice7d.toFixed(2)}
        </p>
      )}
      <Separator />
      <div className="flex items-center gap-4">
        <ScoreRing value={conf} size={56} stroke={5} label="Forecast confidence" />
        <div>
          <Caption>Confidence</Caption>
          <p className="text-sm font-semibold">{titleCase(predictions.confidenceLabel)}</p>
        </div>
      </div>
      <Disclaimer className="mt-auto">Signals, not guarantees: a trend line through past prices.</Disclaimer>
    </Section>
  );
}

/** Greyed-out forecast: shows how far tracking has got and leads into the watchlist. */
function ForecastLocked({ days, keyword, country }: { days: number; keyword: string; country: string }) {
  const readOnly = useReadOnly();
  const tracked = Math.min(days, FORECAST_MIN_DAYS);
  return (
    <Card className="fade-up col-span-12 min-w-0 gap-4 border-dashed bg-transparent shadow-none lg:col-span-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl tracking-[-0.01em] text-muted-foreground">
          <ChartLine className="size-5" aria-hidden />
          <h2>7-day price forecast</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Forecast unlocks after {FORECAST_MIN_DAYS} days of tracking.
        </p>
        <div className="grid gap-1.5">
          <div
            className="grid grid-cols-7 gap-1"
            role="img"
            aria-label={`${tracked} of ${FORECAST_MIN_DAYS} days tracked`}
          >
            {Array.from({ length: FORECAST_MIN_DAYS }, (_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full", i < tracked ? "bg-sky" : "bg-track")} />
            ))}
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {tracked} of {FORECAST_MIN_DAYS} days tracked
          </span>
        </div>
        {!readOnly && <TrackButton keyword={keyword} country={country} className="w-fit" />}
      </CardContent>
    </Card>
  );
}

// ================================================
// SCORES
// ================================================

interface Explained {
  title: string;
  score: number;
  explanation: ScoreExplanation;
}

/** Lets any tile in the grid (including the streamed sentiment tile) open the shared explanation panel. */
const ExplainContext = createContext<{
  open: Explained | null;
  panelId: string;
  toggle: (e: Explained) => void;
} | null>(null);

export function ScoreGrid({
  scores,
  explain,
  sentiment,
}: {
  scores: Analysis["nicheAnalysis"]["scores"];
  explain?: Analysis["nicheAnalysis"]["explain"];
  sentiment: ReactNode;
}) {
  const [open, setOpen] = useState<Explained | null>(null);
  const panelId = useId();
  const toggle = (e: Explained) => setOpen((cur) => (cur?.title === e.title ? null : e));

  // Reports saved before `explain` existed stored competition as ease, not intensity.
  const competitionEase = explain ? 100 - scores.competition : scores.competition;
  const items = [
    { title: "Overall", score: scores.overall, hint: "Combined health", explanation: explain?.overall },
    { title: "Opportunity", score: scores.opportunity, hint: "Entry potential", explanation: explain?.opportunity },
    { title: "Demand", score: scores.demand, hint: "Search interest", explanation: explain?.demand },
    {
      title: "Competition",
      score: competitionEase,
      hint: "Higher = easier",
      explanation: explain?.competitionEase,
    },
    { title: "Price health", score: scores.priceHealth, hint: "Margin potential", explanation: explain?.priceHealth },
  ];
  return (
    <ExplainContext.Provider value={{ open, panelId, toggle }}>
      {explain && <Caption>Select a score to see how it was calculated.</Caption>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((s) => (
          <ScoreTile key={s.title} {...s} />
        ))}
        {/* Comes from news data, so the streaming view fills it in later. */}
        {sentiment}
      </div>
      {open && <ExplanationPanel id={panelId} item={open} onClose={() => setOpen(null)} />}
    </ExplainContext.Provider>
  );
}

const signed = (n: number) => {
  const v = Number.isInteger(n) ? String(Math.abs(n)) : Math.abs(n).toFixed(1);
  return n < 0 ? `−${v}` : `+${v}`;
};

function ExplanationPanel({ id, item, onClose }: { id: string; item: Explained; onClose: () => void }) {
  const { base, baseLabel, parts } = item.explanation;
  const raw = parts.reduce((s, p) => s + p.points, base);
  const clamped = Math.round(raw) !== item.score;
  // One-line version: "100, 22 sellers (−40), 45% of listings on big marketplaces (−13.5)"
  const equation = [
    base !== 0 ? `${base} (${(baseLabel ?? "start").toLowerCase()})` : null,
    ...parts.filter((p) => p.points !== 0).map((p) => `${p.label} (${signed(p.points)})`),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div id={id} role="region" aria-label={`How ${item.title} is calculated`} className="rounded-md border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold">
            {item.title} <span className="tabular-nums">{item.score}</span>
          </h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            = {equation || "0"}
            {clamped && " (kept within 0–100)"}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close explanation">
          <X />
        </Button>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm tabular-nums">
        {base !== 0 && (
          <>
            <dt className="text-muted-foreground">{baseLabel ?? "Starting point"}</dt>
            <dd className="text-right font-medium">{base}</dd>
          </>
        )}
        {parts.map((p) => (
          <div key={p.label} className="contents">
            <dt>{p.label}</dt>
            <dd className={cn("text-right font-medium", p.points === 0 && "text-muted-foreground")}>
              {p.points === 0 ? "±0" : signed(p.points)}
            </dd>
          </div>
        ))}
        <dt className="mt-1 border-t pt-1.5 font-semibold">{item.title}</dt>
        <dd className="mt-1 border-t pt-1.5 text-right font-bold">{item.score}</dd>
      </dl>
    </div>
  );
}

export const SENTIMENT_TILE = { title: "Sentiment", hint: "News tone" } as const;

export function SentimentTile({
  sentiment,
  unavailable,
}: {
  sentiment: Analysis["sentimentAnalysis"];
  /** NewsData didn't answer: say so instead of "No news yet". */
  unavailable?: boolean;
}) {
  const { positive, neutral, negative } = sentiment.distribution;
  const total = positive + neutral + negative;
  if (unavailable || total === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md bg-secondary px-2 py-4 text-center opacity-60">
        <span className="grid size-[72px] place-items-center rounded-full border-[6px] border-track text-xs font-semibold text-muted-foreground">
          —
        </span>
        <span className="text-sm font-semibold">{SENTIMENT_TILE.title}</span>
        <span className="text-xs font-medium text-muted-foreground">{unavailable ? "News unavailable" : "No news yet"}</span>
      </div>
    );
  }
  const score = Math.round((sentiment.score + 1) * 50);
  return (
    <ScoreTile
      {...SENTIMENT_TILE}
      score={score}
      explanation={{
        base: 50,
        baseLabel: "Neutral",
        parts: [
          {
            label: `Net tone of ${total} article${total === 1 ? "" : "s"} (${positive} positive, ${neutral} neutral, ${negative} negative)`,
            points: score - 50,
          },
        ],
      }}
    />
  );
}

export function ScoreTile({
  title,
  score,
  hint,
  explanation,
}: {
  title: string;
  score: number;
  hint: string;
  explanation?: ScoreExplanation;
}) {
  const ctx = useContext(ExplainContext);
  const body = (
    <>
      <ScoreRing value={score} label={title} />
      <span className="text-sm font-semibold">{title}</span>
      <span className="text-xs font-medium text-muted-foreground">{hint}</span>
    </>
  );
  const base = "flex flex-col items-center gap-2 rounded-md bg-secondary px-2 py-4 text-center";
  if (!explanation || !ctx) return <div className={base}>{body}</div>;

  const expanded = ctx.open?.title === title;
  return (
    <button
      type="button"
      onClick={() => ctx.toggle({ title, score: Math.round(score), explanation })}
      aria-expanded={expanded}
      aria-controls={expanded ? ctx.panelId : undefined}
      title={`How ${title} is calculated`}
      className={cn(
        base,
        "cursor-pointer outline-none transition-shadow hover:ring-2 hover:ring-ring/40 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        expanded && "ring-2 ring-ring",
      )}
    >
      {body}
    </button>
  );
}

// ================================================
// PRICE
// ================================================

export function PriceIntelligence({
  pricing,
  yourPrice,
}: {
  pricing: Analysis["nicheAnalysis"]["pricing"];
  /** The merchant's own price for this product, when known. */
  yourPrice?: number | null;
}) {
  const c = pricing.currency;
  const d = pricing.distribution;
  const range = priceRange(pricing.priceDispersion);
  const detailed = useDetailedView();

  return (
    <>
      <Stats>
        <Stat label="Listed prices" value={`${c}${pricing.min}–${c}${pricing.max}`} hint={`Average ${c}${pricing.avg}`} />
        <Stat
          label="Suggested entry"
          value={<span className="text-accent-text">{`${c}${pricing.suggestedEntry}`}</span>}
          hint="Cheaper than 3 in 4 listings"
        />
        <Stat label="Price range" value={range.label} hint={range.hint} />
      </Stats>
      <Separator />
      <Caption>Listings by price tier</Caption>
      {detailed ? (
        <PriceHistogram pricing={pricing} yourPrice={yourPrice} />
      ) : (
        <BrandChart
          ariaLabel={`Listings by price tier: under 25: ${d.under25}, 25 to 50: ${d.tier25to50}, 50 to 100: ${d.tier50to100}, over 100: ${d.over100}`}
          points={[
            { label: "Under 25", value: d.under25 },
            { label: "25–50", value: d.tier25to50 },
            { label: "50–100", value: d.tier50to100 },
            { label: "100+", value: d.over100 },
          ]}
        />
      )}
    </>
  );
}

// ================================================
// DEMAND
// ================================================

export function DemandSignals({ demand }: { demand: Analysis["nicheAnalysis"]["demand"] }) {
  return (
    <>
      <Stats>
        <Stat label="Keyword variations" value={fmt(demand.keywordCount)} />
        <Stat label="Buyer questions" value={fmt(demand.questionCount)} />
        <Stat label="Search results" value={fmt(demand.searchResultCount)} />
      </Stats>
      {demand.demandSignals.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {demand.demandSignals.map((s, i) => (
            <Badge key={i} variant="secondary">
              {s}
            </Badge>
          ))}
        </div>
      )}
      {demand.buyerQuestions.length > 0 && (
        <>
          <Separator />
          <Caption>Questions buyers ask. Answer them in your listing.</Caption>
          <BulletList items={demand.buyerQuestions.slice(0, 5).map((q) => q.question)} />
        </>
      )}
    </>
  );
}

// ================================================
// EXPLORE NEXT
// ================================================

function ExploreNext({
  underserved,
  related,
  onExplore,
  disabled,
}: {
  underserved: string[];
  related: string[];
  onExplore?: (keyword: string) => void;
  disabled?: boolean;
}) {
  const chips = (items: string[], highlight: boolean) => (
    <div className="flex flex-wrap gap-2">
      {items.map((k) =>
        onExplore ? (
          <KeywordChip key={k} onClick={() => onExplore(k)} disabled={disabled} highlight={highlight} title={`Analyze "${k}"`}>
            {k}
          </KeywordChip>
        ) : (
          <Badge key={k} variant={highlight ? "secondary" : "outline"}>
            {k}
          </Badge>
        ),
      )}
    </div>
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {underserved.length > 0 && (
        <div className="grid content-start gap-2">
          <Caption>Underserved niches: searched for, but few listings match</Caption>
          {chips(underserved, true)}
        </div>
      )}
      {related.length > 0 && (
        <div className="grid content-start gap-2">
          <Caption>Related searches</Caption>
          {chips(related, false)}
        </div>
      )}
      {onExplore && <p className="text-xs text-muted-foreground md:col-span-2">Click a keyword to analyze it.</p>}
    </div>
  );
}

// ================================================
// ALERTS
// ================================================

function RegulatoryAlerts({ alerts }: { alerts: Analysis["regulatoryAlerts"] }) {
  return (
    <div className="grid gap-3">
      {alerts.tariffImpact.currentRate !== null && (
        <Alert variant="info">
          <Info />
          <AlertTitle>
            Estimated tariff rate: <span className="tabular-nums">{alerts.tariffImpact.currentRate}%</span>
          </AlertTitle>
          {alerts.tariffImpact.affectedCategories.length > 0 && (
            <AlertDescription>{alerts.tariffImpact.affectedCategories.slice(0, 3).join(", ")}</AlertDescription>
          )}
        </Alert>
      )}
      {alerts.alerts.map((alert, i) => {
        const strong = alert.severity === "CRITICAL" || alert.severity === "HIGH";
        return (
          <Alert key={i}>
            <AlertTitle className="flex flex-wrap items-center gap-2">
              <Badge variant={strong ? "default" : "outline"}>{titleCase(alert.severity)}</Badge>
              {alert.url ? (
                <a href={alert.url} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">
                  {alert.title}
                </a>
              ) : (
                alert.title
              )}
            </AlertTitle>
            <AlertDescription className="text-card-foreground">
              <p>{alert.description}</p>
              <p className="text-xs text-muted-foreground">
                {alert.source} · {new Date(alert.publishedAt).toLocaleDateString()}
              </p>
            </AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}

// ================================================
// SENTIMENT
// ================================================

export function SentimentAnalysis({ sentiment }: { sentiment: Analysis["sentimentAnalysis"] }) {
  const { positive, neutral, negative } = sentiment.distribution;
  const total = positive + neutral + negative;
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  const score = Math.round(sentiment.score * 100);
  const trendDir: Direction =
    sentiment.trend === "IMPROVING" ? "up" : sentiment.trend === "DECLINING" ? "down" : "flat";

  return (
    <>
      <Stats>
        <Stat
          label="Sentiment score"
          value={
            <Delta dir={score > 0 ? "up" : score < 0 ? "down" : "flat"}>
              {score > 0 ? "+" : score < 0 ? "−" : ""}
              {Math.abs(score)}%
            </Delta>
          }
        />
        <Stat label="Trend" value={<Delta dir={trendDir}>{titleCase(sentiment.trend)}</Delta>} />
      </Stats>

      <div className="grid gap-2">
        <Caption>{fmt(total)} articles</Caption>
        <div
          className="flex h-2 overflow-hidden rounded-full bg-track"
          role="img"
          aria-label={`${positive} positive, ${neutral} neutral, ${negative} negative`}
        >
          <span className="bg-sky" style={{ width: `${pct(positive)}%` }} />
          <span className="bg-electric/45" style={{ width: `${pct(neutral)}%` }} />
          <span className="bg-down/60" style={{ width: `${pct(negative)}%` }} />
        </div>
        <div className="flex flex-wrap gap-3 text-sm font-medium">
          <Delta dir="up">{positive} positive</Delta>
          <Delta dir="flat">{neutral} neutral</Delta>
          <Delta dir="down">{negative} negative</Delta>
        </div>
      </div>

      {sentiment.topPositiveHeadlines.length > 0 && (
        <>
          <Separator />
          <Caption>Positive headlines</Caption>
          <BulletList items={sentiment.topPositiveHeadlines.slice(0, 3)} />
        </>
      )}
      {sentiment.topNegativeHeadlines.length > 0 && (
        <>
          <Caption>Negative headlines</Caption>
          <BulletList items={sentiment.topNegativeHeadlines.slice(0, 3)} />
        </>
      )}
    </>
  );
}

// ================================================
// COMPETITION
// ================================================

export function CompetitionBreakdown({ competition }: { competition: Analysis["nicheAnalysis"]["competition"] }) {
  const detailed = useDetailedView();
  return (
    <>
      <Stats>
        <Stat
          label="Sellers"
          value={fmt(competition.uniqueSellers)}
          hint={`unique of ${fmt(competition.totalSellers)} listings`}
        />
        <Stat
          label="On big marketplaces"
          value={`${competition.marketplaceDominance}%`}
          hint="of listings (Amazon, eBay, Walmart…)"
        />
        <Stat label="Top 3 sellers hold" value={`${competition.top3Concentration}%`} hint="of listings" />
        <Stat
          label="Reviews you'd need to compete"
          value={fmt(competition.reviewBarrier)}
          hint={`${reviewHurdle(competition.reviewBarrier)}: what the top 5 products average`}
        />
      </Stats>

      {detailed && (
        <div className="grid gap-2">
          <Caption>Who holds the listings</Caption>
          <SellerShareBar competition={competition} />
        </div>
      )}

      {competition.bigPlayerPresence.length > 0 && (
        <Alert variant="info">
          <Info />
          <AlertTitle>Large sellers present: {competition.bigPlayerPresence.join(", ")}</AlertTitle>
        </Alert>
      )}

      {competition.topSellers.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Seller</TableHead>
              <TableHead className="text-right">Listings</TableHead>
              <TableHead className="w-2/5">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {competition.topSellers.map((s) => (
              <TableRow key={s.name}>
                <TableCell className="font-semibold">{s.name}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{fmt(s.count)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <Progress value={Math.min(100, s.share)} className="h-1.5" aria-label={`${s.name} share`} />
                    <span className="min-w-10 text-right font-medium tabular-nums">{s.share}%</span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}

// ================================================
// FACTORS
// ================================================

function FactorAnalysis({ factors }: { factors: Analysis["predictions"]["factors"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Factor</TableHead>
          <TableHead className="text-right">Correlation</TableHead>
          <TableHead>Significant</TableHead>
          <TableHead>What it means</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {factors.map((f) => {
          const dir: Direction = f.correlation > 0.05 ? "up" : f.correlation < -0.05 ? "down" : "flat";
          return (
            <TableRow key={f.name}>
              <TableCell className="font-semibold">{f.name}</TableCell>
              <TableCell className="text-right font-medium">
                <Delta dir={dir}>
                  {f.correlation > 0 ? "+" : f.correlation < 0 ? "−" : ""}
                  {Math.abs(f.correlation).toFixed(3)}
                </Delta>
              </TableCell>
              <TableCell>
                {f.isSignificant ? <Badge variant="signal">Yes</Badge> : <Badge variant="outline">No</Badge>}
              </TableCell>
              <TableCell className="whitespace-normal text-muted-foreground">{f.interpretation}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

// ================================================
// TOP PRODUCTS
// ================================================

function TopProducts({ products }: { products: Analysis["nicheAnalysis"]["topProducts"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Product</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead className="text-right">Rating</TableHead>
          <TableHead className="text-right">Reviews</TableHead>
          <TableHead>Seller</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((p, i) => (
          <TableRow key={i}>
            <TableCell className="max-w-[420px] truncate" title={p.title}>
              {p.link ? (
                <a
                  href={p.link}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex max-w-full items-center gap-1.5 font-medium text-accent-text hover:underline"
                >
                  <span className="truncate">{p.title}</span>
                  <ExternalLink className="size-3.5 flex-none" aria-hidden />
                  <span className="sr-only">(opens listing in a new tab)</span>
                </a>
              ) : (
                p.title
              )}
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">{p.price}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">{p.rating ? `${p.rating} / 5` : "—"}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {p.reviews != null ? fmt(p.reviews) : "—"}
            </TableCell>
            <TableCell className="text-muted-foreground">{p.source}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
