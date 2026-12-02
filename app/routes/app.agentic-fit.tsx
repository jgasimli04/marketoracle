/**
 * Oraken: Agentic Fit.
 * How ready the store is for AI shopping agents, and which operations suit AI agents.
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { ArrowRight, Bot, Check, ExternalLink, Info, Loader2, Minus, ShieldCheck, Sparkles, Wrench, X } from "lucide-react";
import { authenticate } from "../shopify.server";
import { EmptyCatalogError, latestAudits, runAgenticAudit, saveAudit } from "../services/agenticFit.server";
import {
  AUDIT_PRODUCTS,
  AUTOMATION_AREAS,
  FIT_LEVEL_LABEL,
  ORDERS_PER_DAY_FULL,
  PRODUCTS_FULL,
  PRODUCT_SHARE,
  READINESS_BAND,
  READINESS_CHECKS,
} from "~/lib/agentic";
import type { AgenticFitReport, FitLevel } from "~/lib/agentic";
import { Delta, OrbitLoader, ScoreRing } from "~/components/brand";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { MeshGradient } from "~/components/dashboard/MeshGradient";
import { useVerdictTheme } from "~/components/dashboard/verdictTheme";
import { formatDate } from "~/components/dashboard/history";
import { sound } from "~/lib/sound";
import { cn } from "~/lib/utils";
import { Alert, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";

// ================================================
// ROUTE HANDLERS
// ================================================

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [latest, previous] = await latestAudits(session.shop, 2);
  return { latest: latest ?? null, previous: previous ?? null };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  try {
    const report = await runAgenticAudit(admin);
    await saveAudit(session.shop, report).catch((err) => console.error("Could not save audit:", err));
    return { error: null };
  } catch (err) {
    if (err instanceof EmptyCatalogError) {
      return { error: "No active products to audit yet. Add or activate a product, then run the audit again." };
    }
    console.error("Agentic Fit audit failed:", err);
    return { error: "We couldn't read your catalog just now. Try again in a minute." };
  }
};

// ================================================
// PAGE
// ================================================

export default function AgenticFit() {
  const { latest, previous } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const running = fetcher.state !== "idle";
  const error = !running ? fetcher.data?.error : null;

  const report = latest?.report ?? null;
  const tone = !running && report ? READINESS_BAND[report.readiness.band].tone : null;
  useVerdictTheme(tone);

  // Cue when a fresh audit lands (the loader revalidates after the action).
  const landedId = fetcher.state === "idle" && fetcher.data?.error === null ? latest?.id : undefined;
  useEffect(() => {
    if (landedId && tone) sound.reveal(tone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landedId]);
  useEffect(() => {
    if (error) sound.error();
  }, [error]);

  const runAudit = () => {
    if (running) return;
    sound.start();
    fetcher.submit({}, { method: "POST" });
  };

  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="grid grid-cols-12 gap-4">
          <Card
            className="hero-surface hero-search relative isolate col-span-12 overflow-hidden"
            data-loading={running || undefined}
            data-verdict={tone?.toLowerCase()}
            aria-labelledby="af-title"
          >
            <MeshGradient tone={tone} />
            <CardContent className="flex flex-col gap-6">
              <div className="grid max-w-[680px] gap-2">
                <p className="text-sm font-semibold tracking-[0.08em] text-white/70 uppercase">Agentic Fit</p>
                <h1
                  id="af-title"
                  className="text-[32px] leading-10 font-bold tracking-[-0.02em] text-balance sm:text-[40px] sm:leading-12"
                >
                  Get found by AI agents, and put them to work.
                </h1>
                <p className="text-lg text-muted-foreground">
                  How ready your catalog is for AI shopping agents, and which parts of your store are worth handing to
                  an agent.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button size="lg" onClick={runAudit} disabled={running} className="group">
                  {running ? (
                    <>
                      <Loader2 className="size-[18px] animate-spin" aria-hidden />
                      Auditing your store…
                    </>
                  ) : (
                    <>
                      {report ? "Run a new audit" : "Audit my store"}
                      <ArrowRight
                        className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </>
                  )}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {latest ? `Last audit ${formatDate(latest.createdAt)}. ` : ""}
                  Reads your own store only, so it doesn&apos;t use your monthly analyses.
                </p>
              </div>
              {error && (
                <Alert variant="info" role="alert">
                  <Info />
                  <AlertTitle>{error}</AlertTitle>
                </Alert>
              )}
            </CardContent>
          </Card>

          {running && (
            <Card className="col-span-12 shadow-card">
              <OrbitLoader label={`Checking up to ${AUDIT_PRODUCTS} products, your store policies and order pace…`} />
            </Card>
          )}

          {!running && report && <AuditResults report={report} previous={previous?.report ?? null} />}
          {!running && !report && <Intro />}
          <ScoringTable />
        </div>
      </main>
    </div>
  );
}

// ================================================
// SECTIONS
// ================================================

function Intro() {
  const items = [
    {
      icon: <Sparkles className="size-5 text-accent-text" aria-hidden />,
      title: "Agent readiness",
      body: "AI shopping agents in ChatGPT, Perplexity, Gemini and Copilot pick products from structured catalog data. We check whether yours has what they read: descriptions, barcodes, categories, alt text, FAQs and policies.",
    },
    {
      icon: <Bot className="size-5 text-accent-text" aria-hidden />,
      title: "Automation fit",
      body: "Support, catalog content, merchandising and order operations each suit AI agents differently. We score each from your catalog and order pace, so you know where an agent pays off first.",
    },
  ];
  return (
    <>
      {items.map((i) => (
        <Card key={i.title} className="col-span-12 shadow-card md:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              {i.icon}
              <h2>{i.title}</h2>
            </CardTitle>
            <CardDescription>{i.body}</CardDescription>
          </CardHeader>
        </Card>
      ))}
    </>
  );
}

function AuditResults({ report, previous }: { report: AgenticFitReport; previous: AgenticFitReport | null }) {
  const { readiness, automation, catalog } = report;
  const band = READINESS_BAND[readiness.band];
  const top = automation.areas[0];
  const scope =
    catalog.activeProducts !== null && catalog.activeProducts > catalog.checked
      ? `Checked your ${catalog.checked} most recently updated of ${catalog.activeProducts.toLocaleString("en-US")} active products.`
      : `Checked all ${catalog.checked} active products.`;

  return (
    <>
      <Card className="col-span-12 shadow-card md:col-span-6" aria-labelledby="af-readiness">
        <CardHeader>
          <CardTitle id="af-readiness" className="flex items-center gap-2 text-lg">
            <Sparkles className="size-5 text-accent-text" aria-hidden />
            Agent readiness
          </CardTitle>
          <CardDescription>Can AI shopping agents find, understand and recommend your products?</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-5">
          <ScoreRing value={readiness.score} size={96} stroke={8} label="Agent readiness" />
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <ToneBadge tone={band.tone}>{band.label}</ToneBadge>
              <ScoreChange now={readiness.score} before={previous?.readiness.score} />
            </div>
            <p className="text-sm text-muted-foreground">{band.summary}</p>
            <p className="text-xs text-muted-foreground">
              Products {readiness.productScore}/100
              {readiness.storeScore !== null ? ` · Store policies ${readiness.storeScore}/100` : " · Store policies couldn't be read"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="col-span-12 shadow-card md:col-span-6" aria-labelledby="af-automation">
        <CardHeader>
          <CardTitle id="af-automation" className="flex items-center gap-2 text-lg">
            <Bot className="size-5 text-accent-text" aria-hidden />
            Automation fit
          </CardTitle>
          <CardDescription>Which parts of running your store are worth handing to an AI agent?</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-5">
          <ScoreRing value={automation.score} size={96} stroke={8} label="Automation fit" />
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={top.level} />
              <ScoreChange now={automation.score} before={previous?.automation.score} />
            </div>
            <p className="text-sm text-muted-foreground">
              Best first agent: <span className="font-semibold text-foreground">{top.label.toLowerCase()}</span> ({top.score}
              /100).
            </p>
            <p className="text-xs text-muted-foreground">{scope}</p>
          </div>
        </CardContent>
      </Card>

      {readiness.fixes.length > 0 && (
        <Card className="col-span-12 shadow-card lg:col-span-7" aria-labelledby="af-fixes">
          <CardHeader>
            <CardTitle id="af-fixes" className="flex items-center gap-2 text-lg">
              <Wrench className="size-5 text-accent-text" aria-hidden />
              What to fix first
            </CardTitle>
            <CardDescription>Ranked by how many readiness points each fix adds.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="divide-y divide-border">
              {readiness.fixes.map((f) => (
                <li key={f.id} className="grid grid-cols-[1fr_auto] items-start gap-4 py-3">
                  <div className="grid gap-1">
                    <p className="text-sm font-semibold">{f.label}</p>
                    <p className="text-xs text-muted-foreground">{f.detail}</p>
                  </div>
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold tabular-nums">
                    +{f.points} pts
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <Card
        className={cn("col-span-12 shadow-card", readiness.fixes.length > 0 && "lg:col-span-5")}
        aria-labelledby="af-coverage"
      >
        <CardHeader>
          <CardTitle id="af-coverage" className="flex items-center gap-2 text-lg">
            <ShieldCheck className="size-5 text-accent-text" aria-hidden />
            Catalog coverage
          </CardTitle>
          <CardDescription>Share of checked products that fully pass each check.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ul className="grid gap-3">
            {readiness.coverage.map((c) => (
              <li key={c.id} className="grid gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {c.passed}/{c.total}
                    {c.partial > 0 && ` · ${c.partial} partly`}
                  </span>
                </div>
                <Progress value={Math.round(c.credit * 100)} aria-label={`${c.label}: ${Math.round(c.credit * 100)}%`} />
              </li>
            ))}
          </ul>
          <div className="grid gap-2 border-t border-border pt-4">
            <p className="text-sm font-medium">Store</p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {readiness.store.map((s) => (
                <li key={s.id} className="flex items-center gap-2 text-sm">
                  {s.passed === null ? (
                    <Minus className="size-4 text-muted-foreground" aria-label="Not checked" />
                  ) : s.passed ? (
                    <Check className="size-4 text-up" aria-label="In place" />
                  ) : (
                    <X className="size-4 text-down" aria-label="Missing" />
                  )}
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card className="col-span-12 shadow-card" aria-labelledby="af-areas">
        <CardHeader>
          <CardTitle id="af-areas" className="flex items-center gap-2 text-lg">
            <Bot className="size-5 text-accent-text" aria-hidden />
            Automation fit by area
          </CardTitle>
          <CardDescription>
            {catalog.ordersPerDay === null
              ? "Order history couldn't be read, so volume-driven areas score low."
              : `Based on ${catalog.ordersScanned.toLocaleString("en-US")} orders over ${catalog.orderWindowDays} days and your catalog.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-4 md:grid-cols-2">
            {automation.areas.map((a) => (
              <li key={a.id} className="grid gap-3 rounded-2xl border border-border p-4">
                <div className="flex items-center gap-4">
                  <ScoreRing value={a.score} size={56} stroke={5} label={a.label} />
                  <div className="grid gap-1">
                    <p className="font-semibold">{a.label}</p>
                    <LevelBadge level={a.level} />
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Would handle:</span> {a.handles}
                </p>
                <ul className="grid list-disc gap-1 pl-5 text-xs text-muted-foreground">
                  {a.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {readiness.weakest.length > 0 && (
        <Card className="col-span-12 shadow-card" aria-labelledby="af-weakest">
          <CardHeader>
            <CardTitle id="af-weakest" className="text-lg">
              Products that need the most work
            </CardTitle>
            <CardDescription>Lowest readiness scores among the products checked. Opens in Shopify admin.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {readiness.weakest.map((p) => (
                <li key={p.id} className="grid items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[auto_1fr_auto]">
                  <ScoreRing value={p.score} size={44} stroke={4} label={`${p.title} readiness`} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" title={p.title}>
                      {p.title}
                    </p>
                    <p className="text-xs text-muted-foreground">Missing: {p.missing.join(", ")}</p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a href={`shopify://admin/products/${p.id.split("/").pop()}`} target="_top">
                      Edit product
                      <ExternalLink aria-hidden />
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function ScoringTable() {
  return (
    <Card className="col-span-12 shadow-card" aria-labelledby="af-scoring">
      <CardHeader>
        <CardTitle id="af-scoring" className="text-lg">
          How this is scored
        </CardTitle>
        <CardDescription>
          Agent readiness is {Math.round(PRODUCT_SHARE * 100)}% product checks (averaged over up to {AUDIT_PRODUCTS}{" "}
          products) and {Math.round((1 - PRODUCT_SHARE) * 100)}% store policies. Automation fit averages four areas;
          order volume reaches full marks at {ORDERS_PER_DAY_FULL} orders a day and catalog size at {PRODUCTS_FULL}{" "}
          products, on a log scale.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Product checks</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Product check
                </th>
                <th scope="col" className="py-2 pr-3 font-medium tabular-nums">
                  Points
                </th>
                <th scope="col" className="py-2 font-medium">
                  Credit
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {READINESS_CHECKS.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="py-2 pr-3 font-medium">
                    {c.label}
                  </th>
                  <td className="py-2 pr-3 tabular-nums">{c.weight}</td>
                  <td className="py-2 text-muted-foreground">{c.rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Automation areas</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Automation area
                </th>
                <th scope="col" className="py-2 font-medium">
                  Built from
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {AUTOMATION_AREAS.map((a) => (
                <tr key={a.id}>
                  <th scope="row" className="py-2 pr-3 font-medium">
                    {a.label}
                  </th>
                  <td className="py-2 text-muted-foreground">{a.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">
            Strong fit at 65+, partial fit at 40 to 64. Readiness: agent ready at 75+, partly ready at 50 to 74.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ================================================
// SMALL PIECES
// ================================================

const TONE_CLASS = {
  ENTER:
    "text-(--verdict-enter) border-[color-mix(in_oklab,var(--verdict-enter)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-enter)_12%,transparent)]",
  WAIT: "text-(--verdict-wait) border-[color-mix(in_oklab,var(--verdict-wait)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-wait)_12%,transparent)]",
  AVOID:
    "text-(--verdict-avoid) border-[color-mix(in_oklab,var(--verdict-avoid)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-avoid)_12%,transparent)]",
} as const;

function ToneBadge({ tone, children }: { tone: keyof typeof TONE_CLASS; children: ReactNode }) {
  return (
    <Badge variant="outline" className={TONE_CLASS[tone]}>
      {children}
    </Badge>
  );
}

const LEVEL_TONE: Record<FitLevel, keyof typeof TONE_CLASS> = { STRONG: "ENTER", PARTIAL: "WAIT", NOT_YET: "AVOID" };

function LevelBadge({ level }: { level: FitLevel }) {
  return <ToneBadge tone={LEVEL_TONE[level]}>{FIT_LEVEL_LABEL[level]}</ToneBadge>;
}

function ScoreChange({ now, before }: { now: number; before: number | undefined }) {
  if (before === undefined) return null;
  const d = Math.round(now - Math.round(before));
  return (
    <Delta dir={d > 0 ? "up" : d < 0 ? "down" : "flat"} size={12} className="text-xs">
      {d === 0 ? "No change" : `${d > 0 ? "+" : ""}${d}`} since last audit
    </Delta>
  );
}
