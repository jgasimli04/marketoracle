/**
 * Oraken analysis report: bento layout on shadcn/ui, Oraken brand.
 * Rendered by app/routes/app._index.tsx once an analysis completes.
 */
import { createContext, useContext, useId, useState } from "react";
import { Modal, TitleBar } from "@shopify/app-bridge-react";
import type { ReactNode } from "react";
import { ChartLine, ExternalLink, Info, Newspaper, X } from "lucide-react";
import type { ComprehensiveAnalysis } from "~/services/analyze.server";
import { BrandChart, Chevron, Delta, ScoreRing } from "~/components/brand";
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
import type { Impact, ScoreFactor, SourceCheck } from "~/lib/report";
import { cn } from "~/lib/utils";
import { KeywordChip } from "./KeywordChip";
import { PriceHistogram, ScoreRadar, SellerShareBar, TrendSparklines } from "./charts";
import { ReportViewToggle, useDetailedView, useReadOnly } from "./reportView";
import { ListingKitSection } from "./ListingKit";
import { ReportActions } from "./ReportActions";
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

      {/* Two columns from here on: narrow (5) on the left, wide (7) on the right. */}
      <ScoresSection>
        <ScoreGrid
          scores={niche.scores}
          factors={niche.factors}
          sentiment={<SentimentTile sentiment={sentimentAnalysis} unavailable={!sources.news.ok} />}
        />
      </ScoresSection>
      <PriceSection niche={niche} check={sources.shopping} />

      <DemandSection niche={niche} check={sources.search} />
      <CompetitionSection niche={niche} check={sources.shopping} />

      <NewsSentimentSection sentiment={sentimentAnalysis} keyword={meta.keyword} check={sources.news} />
      <RecommendationCards recommendations={recommendations} />

      <AlertsSection alerts={regulatoryAlerts} check={sources.alerts} />

      <ListingKitSection niche={niche} report={analysis} />

      <ExploreSection niche={niche} onExplore={onExplore} exploreDisabled={exploreDisabled} />

      <TopProductsSection products={niche.topProducts} />

      <FactorsSection factors={predictions.factors} />

      <ReportMeta analysis={analysis} />
    </>
  );
}

export function ScoresSection({ children }: { children: ReactNode }) {
  return (
    <Section title="Score breakdown" className="lg:col-span-5">
      {children}
    </Section>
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

/** Statistical price drivers: only useful to analysts, so it lives in the detailed view. */
export function FactorsSection({ factors }: { factors: Analysis["predictions"]["factors"] }) {
  const detailed = useDetailedView();
  if (!detailed || factors.length === 0) return null;
  return (
    <Section title="Price factors" className="lg:col-span-12">
      <FactorAnalysis factors={factors} />
    </Section>
  );
}

/** Risks and opportunities in one card. Next steps live in the verdict card. */
export function RecommendationCards({ recommendations }: { recommendations: Analysis["recommendations"] }) {
  const { warnings, opportunities } = recommendations;
  if (warnings.length === 0 && opportunities.length === 0) return null;
  return (
    <Section title="Risks and opportunities" className="lg:col-span-7">
      <div className={cn("grid gap-6", warnings.length > 0 && opportunities.length > 0 && "sm:grid-cols-2")}>
        {warnings.length > 0 && (
          <div className="grid content-start gap-2.5">
            <h3 className="text-sm font-semibold">Watch out for</h3>
            <BulletList items={warnings} tone="down" />
          </div>
        )}
        {opportunities.length > 0 && (
          <div className="grid content-start gap-2.5">
            <h3 className="text-sm font-semibold">Opportunities</h3>
            <BulletList items={opportunities} />
          </div>
        )}
      </div>
    </Section>
  );
}

function NextSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className="grid size-5 flex-none place-items-center rounded-full bg-white/12 text-xs font-bold tabular-nums">
            {i + 1}
          </span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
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
        News unavailable right now: the news feed didn’t respond, so the verdict is based on prices and demand only.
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

export function ReportMeta({ analysis }: { analysis: Analysis }) {
  const { meta } = analysis;
  return (
    <div className="col-span-12 mt-2 grid gap-1 text-xs text-muted-foreground tabular-nums">
      <p>
        {dataConfidenceSentence(dataConfidence(analysis))} Completed in {fmt(meta.processingTime)} ms.
      </p>
      <SourcesSummary sources={reportSources(meta)} />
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
        <CardTitle className="text-base font-semibold tracking-[-0.005em]">
          <h2>{title}</h2>
        </CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

/** Up to three numbers in a row; keeps a fixed grid so values line up across cards. */
export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">{children}</div>;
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

export function BulletList({ items, tone = "sky" }: { items: string[]; tone?: "sky" | "down" }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item, i) => (
        <li
          key={i}
          className={cn(
            "relative pl-5 text-sm before:absolute before:top-[7px] before:left-0.5 before:size-1.5 before:rounded-full",
            tone === "down" ? "before:bg-down" : "before:bg-sky",
          )}
        >
          {item}
        </li>
      ))}
    </ul>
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
  const steps = rec.nextSteps;
  const reasons = rec.reasoning.slice(0, 4);
  return (
    <Card className="hero-surface fade-up col-span-12 overflow-hidden">
      <CardContent className="grid gap-6">
        <div className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-3">
            <h2 className="max-w-[46ch] text-2xl leading-8 font-bold tracking-[-0.01em] text-balance sm:text-[28px] sm:leading-9">
              <span className="mr-2 inline-flex items-center gap-1.5 align-[-2px]">
                <Delta dir={ACTION_DIR[rec.action]} size={22} />
                {rec.action}:
              </span>
              {sentence}
            </h2>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <strong className="font-semibold text-white">“{meta.keyword}”</strong>
              <span aria-hidden>·</span>
              <span>{titleCase(rec.riskLevel)} risk</span>
              <span aria-hidden>·</span>
              <span title={dataConfidenceSentence(data)}>{data.level} data confidence</span>
            </p>
            <MissingSources notices={missingSourceNotices(reportSources(meta))} />
            {detailed && (
              <TrendSparklines history={analysis.history} currency={analysis.nicheAnalysis.pricing.currency} />
            )}
          </div>
          {detailed ? (
            <div className="grid justify-items-center gap-1">
              <ScoreRadar niche={analysis.nicheAnalysis} />
              <span className="text-xs font-medium text-muted-foreground">Overall score</span>
            </div>
          ) : (
            <div className="grid justify-items-center gap-2">
              <ScoreRing value={analysis.nicheAnalysis.scores.overall} size={112} stroke={9} label="Overall score" />
              <span className="text-xs font-medium text-muted-foreground">Overall score</span>
            </div>
          )}
        </div>

        {(steps.length > 0 || reasons.length > 0) && (
          <div className="grid gap-6 border-t pt-5 md:grid-cols-2">
            {steps.length > 0 && (
              <div className="grid content-start gap-3">
                <h3 className="text-sm font-semibold">What to do next</h3>
                <NextSteps steps={steps} />
              </div>
            )}
            {reasons.length > 0 && (
              <div className="grid content-start gap-3">
                <h3 className="text-sm font-semibold">Why this verdict</h3>
                <BulletList items={reasons} />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t pt-4">
          <ForecastLine predictions={analysis.predictions} currency={analysis.nicheAnalysis.pricing.currency} />
          <Disclaimer />
        </div>
      </CardContent>
    </Card>
  );
}

const TREND_DIR: Record<Analysis["predictions"]["priceTrend"], Direction> = {
  RISING: "up",
  STABLE: "flat",
  FALLING: "down",
};

/** One line in the verdict footer: the 7-day forecast, or how far tracking has got towards one. */
function ForecastLine({ predictions, currency }: { predictions: Analysis["predictions"]; currency: string }) {
  const days = predictions.historyDays;
  const locked = predictions.predictedPrice7d === null || (days !== undefined && days < FORECAST_MIN_DAYS);
  const base = "flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums";

  if (locked) {
    const tracked = Math.min(days ?? 0, FORECAST_MIN_DAYS);
    return (
      <p className={base}>
        <ChartLine className="size-4 flex-none" aria-hidden />
        <span>
          7-day price forecast unlocks after {FORECAST_MIN_DAYS} days of tracking ({tracked} of {FORECAST_MIN_DAYS}).
        </span>
      </p>
    );
  }

  const pct = predictions.priceChangePercent;
  return (
    <p className={base}>
      <ChartLine className="size-4 flex-none" aria-hidden />
      <span>7-day price forecast:</span>
      {pct !== null ? (
        <Delta dir={TREND_DIR[predictions.priceTrend]} className="font-semibold">
          {pct > 0 ? "+" : pct < 0 ? "−" : ""}
          {Math.abs(pct)}%
        </Delta>
      ) : (
        <span>not enough data</span>
      )}
      {predictions.predictedPrice7d !== null && (
        <span>
          to {currency}
          {predictions.predictedPrice7d.toFixed(2)} avg
        </span>
      )}
      <span aria-hidden>·</span>
      <span>{titleCase(predictions.confidenceLabel)} confidence</span>
    </p>
  );
}

// ================================================
// SCORES
// ================================================

interface Explained {
  title: string;
  score: number;
  factors: ScoreFactor[];
}

/** Lets any tile in the grid (including the streamed sentiment tile) open the shared explanation panel. */
const ExplainContext = createContext<{
  open: Explained | null;
  panelId: string;
  toggle: (e: Explained) => void;
  /** True when explanations open in the App Bridge modal rather than the inline panel. */
  modal: boolean;
} | null>(null);

export function ScoreGrid({
  scores,
  factors,
  sentiment,
}: {
  scores: Analysis["nicheAnalysis"]["scores"];
  factors?: Analysis["nicheAnalysis"]["factors"];
  sentiment: ReactNode;
}) {
  const [open, setOpen] = useState<Explained | null>(null);
  const panelId = useId();
  // Inside the admin, explanations open in an App Bridge modal. Shared read-only
  // reports run outside the admin (no App Bridge), so they keep the inline panel.
  const useModal = !useReadOnly();
  const toggle = (e: Explained) => setOpen((cur) => (cur?.title === e.title && !useModal ? null : e));

  // Reports saved before explanations existed stored competition as ease, not intensity.
  const competitionEase = factors ? 100 - scores.competition : scores.competition;
  // Overall sits in the verdict card; this list shows the scores behind it.
  const items = [
    { title: "Opportunity", score: scores.opportunity, hint: "Entry potential", factors: factors?.opportunity },
    { title: "Demand", score: scores.demand, hint: "Search interest", factors: factors?.demand },
    {
      title: "Competition",
      score: competitionEase,
      hint: "Higher = easier",
      factors: factors?.competitionEase,
    },
    { title: "Price health", score: scores.priceHealth, hint: "Margin potential", factors: factors?.priceHealth },
  ];
  return (
    <ExplainContext.Provider value={{ open, panelId, toggle, modal: useModal }}>
      {factors && <Caption>Select a score to see what drives it.</Caption>}
      <div className="-mx-2 grid gap-0.5">
        {items.map((s) => (
          <ScoreTile key={s.title} {...s} />
        ))}
        {/* Comes from news data, so the streaming view fills it in later. */}
        {sentiment}
      </div>
      {useModal ? (
        <ExplanationModal id={panelId} item={open} onClose={() => setOpen(null)} />
      ) : (
        open && <ExplanationPanel id={panelId} item={open} onClose={() => setOpen(null)} />
      )}
    </ExplainContext.Provider>
  );
}

/** App Bridge modal listing what drives one score. Keeps the last item while it animates closed. */
function ExplanationModal({ id, item, onClose }: { id: string; item: Explained | null; onClose: () => void }) {
  const [shown, setShown] = useState<Explained | null>(item);
  if (item && item !== shown) setShown(item);
  // useId() returns ":r1:"-style ids; keep the modal id to safe characters.
  const modalId = `score-explain-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Modal id={modalId} open={item !== null} onHide={onClose}>
      <div className="grid gap-3 p-4">{shown && <ExplanationBody item={shown} />}</div>
      <TitleBar title={shown ? `What drives ${shown.title}` : "What drives this score"}>
        <button onClick={onClose}>Close</button>
      </TitleBar>
    </Modal>
  );
}

function ExplanationPanel({ id, item, onClose }: { id: string; item: Explained; onClose: () => void }) {
  return (
    <div id={id} role="region" aria-label={`What drives ${item.title}`} className="rounded-md border bg-card p-4">
      <ExplanationBody item={item} onClose={onClose} />
    </div>
  );
}

const IMPACT: Record<Impact, { label: string; dir: Direction; className: string }> = {
  "strong-positive": { label: "Strong boost", dir: "strong-up", className: "text-foreground" },
  positive: { label: "Boost", dir: "up", className: "text-foreground" },
  neutral: { label: "No effect", dir: "flat", className: "text-muted-foreground" },
  negative: { label: "Drag", dir: "down", className: "text-foreground" },
  "strong-negative": { label: "Strong drag", dir: "down", className: "text-destructive" },
};

/** Each input behind a score and which way it pushed it. Points and weights stay on the server. */
function ExplanationBody({ item, onClose }: { item: Explained; onClose?: () => void }) {
  return (
    <>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold">
            {item.title} <span className="tabular-nums">{item.score}</span>
          </h3>
          <p className="text-xs text-muted-foreground">What pushed this score up or down in this market.</p>
        </div>
        {onClose && (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close explanation">
            <X />
          </Button>
        )}
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm tabular-nums">
        {item.factors.map((f) => {
          const i = IMPACT[f.impact];
          return (
            <div key={f.label} className="contents">
              <dt>{f.label}</dt>
              <dd className={cn("flex items-center justify-end gap-1 font-medium whitespace-nowrap", i.className)}>
                <Chevron dir={i.dir} size={12} />
                {i.label}
              </dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}

/** Sentiment is shown 0-100 with 50 neutral; its single factor reads the same way. */
function toneImpact(score: number): Impact {
  if (score >= 65) return "strong-positive";
  if (score > 55) return "positive";
  if (score >= 45) return "neutral";
  if (score > 35) return "negative";
  return "strong-negative";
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
    return <ScoreRowShell title={SENTIMENT_TILE.title} hint={unavailable ? "News unavailable" : "No news yet"} muted />;
  }
  const score = Math.round((sentiment.score + 1) * 50);
  return (
    <ScoreTile
      {...SENTIMENT_TILE}
      score={score}
      factors={[
        {
          label: `Net tone of ${total} article${total === 1 ? "" : "s"} (${positive} positive, ${neutral} neutral, ${negative} negative)`,
          impact: toneImpact(score),
        },
      ]}
    />
  );
}

export function ScoreTile({
  title,
  score,
  hint,
  factors,
}: {
  title: string;
  score: number;
  hint: string;
  factors?: ScoreFactor[];
}) {
  const ctx = useContext(ExplainContext);
  const v = Math.max(0, Math.min(100, Math.round(score)));
  const body = (
    <>
      <ScoreLabel title={title} hint={hint} />
      <Progress value={v} className="h-1.5" aria-label={`${title}: ${v} of 100`} />
      <span className="text-right text-sm font-bold tabular-nums">{v}</span>
    </>
  );
  const base = SCORE_ROW;
  if (!factors?.length || !ctx) return <div className={base}>{body}</div>;

  const expanded = ctx.open?.title === title;
  return (
    <button
      type="button"
      onClick={() => ctx.toggle({ title, score: Math.round(score), factors })}
      aria-haspopup={ctx.modal ? "dialog" : undefined}
      aria-expanded={ctx.modal ? undefined : expanded}
      aria-controls={!ctx.modal && expanded ? ctx.panelId : undefined}
      title={`What drives ${title}`}
      className={cn(
        base,
        "cursor-pointer text-left outline-none transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50",
        expanded && "bg-secondary",
      )}
    >
      {body}
    </button>
  );
}

/** Label · bar · number, shared by score rows and their placeholders. */
export const SCORE_ROW = "grid grid-cols-[minmax(0,1fr)_minmax(72px,38%)_2rem] items-center gap-4 rounded-md px-2 py-2.5";

function ScoreLabel({ title, hint }: { title: string; hint: string }) {
  return (
    <span className="grid min-w-0">
      <span className="text-sm font-semibold">{title}</span>
      <span className="truncate text-xs text-muted-foreground">{hint}</span>
    </span>
  );
}

/** A score row with no value yet (news missing). */
export function ScoreRowShell({ title, hint, muted }: { title: string; hint: string; muted?: boolean }) {
  return (
    <div className={cn(SCORE_ROW, muted && "opacity-60")}>
      <ScoreLabel title={title} hint={hint} />
      <span className="h-1.5 rounded-full bg-track" />
      <span className="text-right text-sm font-semibold text-muted-foreground">-</span>
    </div>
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
        <Stat label="Listed prices" value={`${c}${pricing.min} to ${c}${pricing.max}`} hint={`Average ${c}${pricing.avg}`} />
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
            { label: "25-50", value: d.tier25to50 },
            { label: "50-100", value: d.tier50to100 },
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
      {/* Buyer questions are in the Listing kit, ready to copy. */}
      {demand.demandSignals.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {demand.demandSignals.map((s, i) => (
            <Badge key={i} variant="secondary">
              {s}
            </Badge>
          ))}
        </div>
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

      {(sentiment.topPositiveHeadlines.length > 0 || sentiment.topNegativeHeadlines.length > 0) && (
        <>
          <Separator />
          <Caption>Top headlines</Caption>
          <BulletList items={sentiment.topPositiveHeadlines.slice(0, 2)} />
          {sentiment.topNegativeHeadlines.length > 0 && (
            <BulletList items={sentiment.topNegativeHeadlines.slice(0, 2)} tone="down" />
          )}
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
          hint={`across ${fmt(competition.totalSellers)} listings`}
        />
        <Stat label="Top 3 sellers hold" value={`${competition.top3Concentration}%`} hint="of listings" />
        <Stat
          label="Reviews to compete"
          value={fmt(competition.reviewBarrier)}
          hint={reviewHurdle(competition.reviewBarrier)}
        />
      </Stats>
      <Caption>
        {competition.marketplaceDominance}% of listings are on big marketplaces
        {competition.bigPlayerPresence.length > 0 && ` · Large sellers: ${competition.bigPlayerPresence.join(", ")}`}
      </Caption>

      {detailed && (
        <div className="grid gap-2">
          <Caption>Who holds the listings</Caption>
          <SellerShareBar competition={competition} />
        </div>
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
            <TableCell className="text-right font-medium tabular-nums">{p.rating ? `${p.rating} / 5` : "-"}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {p.reviews != null ? fmt(p.reviews) : "-"}
            </TableCell>
            <TableCell className="text-muted-foreground">{p.source}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
