/**
 * Oraken: History of past analyses for the current shop.
 *
 * SaaS dashboard layout: page header with actions, a row of overview stat cards, then a
 * table card (underline verdict tabs + search/market toolbar, column header, rows with a
 * per-row action menu, and a pagination footer).
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  Form,
  Link,
  useFetcher,
  useLoaderData,
  useNavigate,
  useNavigation,
  useSearchParams,
  useSubmit,
} from "react-router";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  History as HistoryIcon,
  Layers,
  Loader2,
  MoreHorizontal,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { authenticate } from "../shopify.server";
import {
  PAGE_SIZE,
  countByVerdict,
  deleteAnalysis,
  historyOverview,
  listAnalyses,
  listCountries,
} from "../services/history.server";
import type {
  AnalysisSummary,
  HistoryOverview,
  Verdict,
} from "../services/history.server";
import { AppHeader } from "~/components/dashboard/AppHeader";
import {
  VerdictBadge,
  countryLabel,
  formatDate,
} from "~/components/dashboard/history";
import { RelativeTime } from "~/components/dashboard/Sources";
import { Delta } from "~/components/brand";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { downloadBlob, toast } from "~/lib/browser";
import { normalizeCountry } from "~/lib/markets";
import { sinceLabel } from "~/lib/diff";
import { cn } from "~/lib/utils";

const VERDICTS: Verdict[] = ["ENTER", "WAIT", "AVOID"];
const VERDICT_LABEL: Record<Verdict, string> = {
  ENTER: "Enter",
  WAIT: "Wait",
  AVOID: "Avoid",
};
const verdictColor = (v: Verdict) => `var(--verdict-${v.toLowerCase()})`;
const fmt = (n: number) => n.toLocaleString("en-US");

// ================================================
// ROUTE HANDLERS
// ================================================

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const q = url.searchParams.get("q")?.trim() || undefined;
  const actionParam = url.searchParams.get("action")?.toUpperCase();
  const action = VERDICTS.includes(actionParam as Verdict)
    ? (actionParam as Verdict)
    : undefined;
  const country =
    normalizeCountry(url.searchParams.get("country")) ?? undefined;
  const page = Number(url.searchParams.get("page")) || 1;

  const [list, countries, counts, overview] = await Promise.all([
    listAnalyses(session.shop, { q, action, country, page }),
    listCountries(session.shop),
    countByVerdict(session.shop, { q, country }),
    historyOverview(session.shop),
  ]);
  return { ...list, countries, counts, overview, pageSize: PAGE_SIZE };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const id = formData.get("id");

  if (formData.get("intent") === "delete" && typeof id === "string") {
    const ok = await deleteAnalysis(session.shop, id);
    return { ok };
  }
  return { ok: false };
};

// ================================================
// PAGE
// ================================================

/** Shared column template so the header row and every report row line up. */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto_36px] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_96px_128px_112px_104px_36px]";

export default function History() {
  const {
    items,
    total,
    page,
    pageCount,
    pageSize,
    countries,
    counts,
    overview,
  } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const activeVerdict = params.get("action")?.toUpperCase() ?? "";
  const activeCountry = normalizeCountry(params.get("country")) ?? "";
  const isFiltered = Boolean(q || activeVerdict || activeCountry);
  const allCount = counts.ENTER + counts.WAIT + counts.AVOID;
  const isLoading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/app/history";

  const hrefWith = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    return s ? `/app/history?${s}` : "/app/history";
  };

  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        {/* Page header */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-1">
            <h1 className="text-[28px] leading-9 font-bold tracking-[-0.02em]">
              History
            </h1>
            <p className="text-sm text-muted-foreground">
              Every analysis you run, and how it changed since the last run.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {overview.total > 0 && <ExportButton params={params} />}
            <Button asChild>
              <Link to="/app">
                <Plus />
                New analysis
              </Link>
            </Button>
          </div>
        </header>

        {overview.total > 0 && <OverviewCards overview={overview} />}

        {/* Filters: their own row, detached from the list card */}
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <nav
            aria-label="Filter by verdict"
            className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[10px] bg-secondary/60 p-0.5"
          >
            {(["", ...VERDICTS] as const).map((v) => {
              const active = activeVerdict === v;
              const count = v ? counts[v] : allCount;
              return (
                <Link
                  key={v || "all"}
                  to={hrefWith({ action: v || null, page: null })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30",
                    active &&
                      "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.25)]",
                  )}
                >
                  {v && (
                    <span
                      className="size-1.5 rounded-full"
                      style={{ background: verdictColor(v) }}
                      aria-hidden
                    />
                  )}
                  {v ? VERDICT_LABEL[v] : "All"}
                  <span
                    className={cn(
                      "text-[11px] font-medium tabular-nums transition-colors",
                      active
                        ? "text-foreground/70"
                        : "text-muted-foreground/70",
                    )}
                  >
                    {fmt(count)}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-1">
            <SearchBox
              q={q}
              activeVerdict={activeVerdict}
              activeCountry={activeCountry}
              clearHref={hrefWith({ q: null, page: null })}
            />
            {countries.length > 1 && (
              <Select
                value={activeCountry || "all"}
                onValueChange={(v) =>
                  navigate(
                    hrefWith({ country: v === "all" ? null : v, page: null }),
                  )
                }
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filter by market"
                  className="h-8 gap-1.5 rounded-[8px] border-transparent bg-transparent px-2.5 text-[13px] font-medium text-muted-foreground shadow-none hover:border-transparent hover:bg-secondary hover:text-foreground focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-ring/30 data-[state=open]:border-transparent data-[state=open]:bg-secondary data-[state=open]:text-foreground data-[state=open]:ring-0 dark:bg-transparent [&_svg]:size-3.5"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All markets</SelectItem>
                  {countries.map((c) => (
                    <SelectItem key={c} value={c}>
                      {countryLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {isFiltered && (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-8 rounded-[8px] px-2.5 text-[13px] font-medium text-muted-foreground [&_svg]:size-3.5"
              >
                <Link to="/app/history" replace>
                  <X />
                  Clear filters
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Reports list */}
        <Card className="relative gap-0 overflow-hidden py-0 shadow-card">
          {isLoading && (
            <div
              className="loading-bar absolute inset-x-0 top-0 z-10 h-0.5"
              role="progressbar"
              aria-label="Loading reports"
            />
          )}
          {items.length === 0 ? (
            <EmptyHistory filtered={isFiltered} />
          ) : (
            <div
              className={cn(
                "transition-opacity duration-200",
                isLoading && "opacity-50",
              )}
              aria-busy={isLoading}
            >
              <div
                className={cn(
                  ROW_GRID,
                  "hidden border-b bg-secondary/30 px-4 py-2 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase sm:px-6 md:grid",
                )}
                aria-hidden
              >
                <span>Product</span>
                <span>Verdict</span>
                <span>Score</span>
                <span>Since last run</span>
                <span>Analyzed</span>
                <span />
              </div>
              <ul aria-label="Saved reports">
                {items.map((item, i) => (
                  <HistoryRow key={item.id} item={item} index={i} />
                ))}
              </ul>
            </div>
          )}

          {total > 0 && (
            <nav
              aria-label="Pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t bg-secondary/20 px-4 py-3 text-sm sm:px-6"
            >
              <span className="text-muted-foreground tabular-nums">
                Showing{" "}
                <span className="font-medium text-foreground">{first}</span> to{" "}
                <span className="font-medium text-foreground">{last}</span> of{" "}
                <span className="font-medium text-foreground">
                  {fmt(total)}
                </span>{" "}
                reports
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-2">
                  <span className="mr-1 hidden text-muted-foreground tabular-nums sm:inline">
                    Page {page} of {pageCount}
                  </span>
                  <PageLink
                    to={hrefWith({ page: String(page - 1) })}
                    disabled={page <= 1}
                  >
                    <ChevronLeft />
                    Previous
                  </PageLink>
                  <PageLink
                    to={hrefWith({ page: String(page + 1) })}
                    disabled={page >= pageCount}
                  >
                    Next
                    <ChevronRight />
                  </PageLink>
                </div>
              )}
            </nav>
          )}
        </Card>
      </main>
    </div>
  );
}

// ================================================
// OVERVIEW CARDS
// ================================================

function OverviewCards({ overview }: { overview: HistoryOverview }) {
  const { total, lastWeek, niches, avgScore, verdicts } = overview;
  const avg = avgScore === null ? null : Math.round(avgScore);
  return (
    <section
      aria-label="Overview"
      className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
    >
      <StatCard icon={FileText} label="Reports" value={fmt(total)}>
        {lastWeek > 0 ? (
          <Delta dir="up" size={11} className="font-medium">
            {fmt(lastWeek)} this week
          </Delta>
        ) : (
          "None this week"
        )}
      </StatCard>
      <StatCard icon={Layers} label="Niches analyzed" value={fmt(niches)}>
        Unique keyword and market pairs
      </StatCard>
      <StatCard
        icon={Gauge}
        label="Average score"
        className="col-span-2 sm:col-span-1"
        value={
          avg === null ? (
            "-"
          ) : (
            <>
              {avg}
              <span className="ml-0.5 text-sm font-medium text-muted-foreground">
                /100
              </span>
            </>
          )
        }
      >
        {avg !== null && (
          <ScoreBar
            value={avg}
            color="var(--primary)"
            className="mt-1.5 h-1.5 w-full"
            label={`Average score ${avg} of 100`}
          />
        )}
      </StatCard>
      <StatCard
        icon={PieChart}
        label="Verdict mix"
        className="col-span-2 sm:col-span-3 lg:col-span-2"
        value={
          <>
            {total ? Math.round((verdicts.ENTER / total) * 100) : 0}%
            <span className="ml-1.5 text-sm font-medium text-muted-foreground">
              enter
            </span>
          </>
        }
      >
        <VerdictMix verdicts={verdicts} total={total} />
      </StatCard>
    </section>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  children,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "fade-up gap-0 py-0 shadow-card transition-colors hover:border-foreground/15",
        className,
      )}
    >
      <CardContent className="grid content-start gap-1 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
          <span
            className="grid size-7 place-items-center rounded-[8px] bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] text-accent-text"
            aria-hidden
          >
            <Icon className="size-3.5" />
          </span>
        </div>
        <span className="text-[26px] leading-8 font-bold tracking-[-0.02em] tabular-nums">
          {value}
        </span>
        <div className="min-h-4 text-xs text-muted-foreground">{children}</div>
      </CardContent>
    </Card>
  );
}

function VerdictMix({
  verdicts,
  total,
}: {
  verdicts: Record<Verdict, number>;
  total: number;
}) {
  return (
    <div className="mt-1.5 grid gap-2.5">
      <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-track"
        role="img"
        aria-label={VERDICTS.map(
          (v) => `${verdicts[v]} ${VERDICT_LABEL[v]}`,
        ).join(", ")}
      >
        {VERDICTS.map((v) =>
          verdicts[v] > 0 ? (
            <span
              key={v}
              style={{
                width: `${(verdicts[v] / total) * 100}%`,
                background: verdictColor(v),
              }}
            />
          ) : null,
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums" aria-hidden>
        {VERDICTS.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5">
            <span
              className="size-2 rounded-[3px]"
              style={{ background: verdictColor(v) }}
            />
            <span className="text-foreground/90">{VERDICT_LABEL[v]}</span>
            <span className="font-medium text-foreground">
              {fmt(verdicts[v])}
            </span>
            <span>
              {total ? Math.round((verdicts[v] / total) * 100) : 0}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ================================================
// FILTERS
// ================================================

/** Filters as you type (after a short pause); Enter submits straight away. */
function SearchBox({
  q,
  activeVerdict,
  activeCountry,
  clearHref,
}: {
  q: string;
  activeVerdict: string;
  activeCountry: string;
  clearHref: string;
}) {
  const submit = useSubmit();
  const [text, setText] = useState(q);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Follow the URL when it changes from outside (clear button, back/forward), but never
  // overwrite what the merchant is typing.
  useEffect(() => {
    if (document.activeElement?.id !== "history-q") setText(q);
  }, [q]);

  return (
    <Form
      method="get"
      role="search"
      className="relative w-full sm:w-[200px]"
      onChange={(e) => {
        const form = e.currentTarget;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(
          () => submit(form, { replace: true }),
          350,
        );
      }}
      onSubmit={() => window.clearTimeout(timer.current)}
    >
      {activeVerdict && (
        <input type="hidden" name="action" value={activeVerdict} />
      )}
      {activeCountry && (
        <input type="hidden" name="country" value={activeCountry} />
      )}
      <Label htmlFor="history-q" className="sr-only">
        Search products
      </Label>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="history-q"
        name="q"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search products"
        className="h-8 rounded-[8px] border-transparent bg-secondary/70 pr-8 pl-8 text-[13px] shadow-none hover:border-transparent hover:bg-secondary focus-visible:border-ring/50 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/15 focus-visible:hover:border-ring/50 dark:bg-secondary/70 [&::-webkit-search-cancel-button]:hidden"
        autoComplete="off"
      />
      {text && (
        <Link
          to={clearHref}
          replace
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-[6px] text-muted-foreground hover:bg-card hover:text-foreground"
        >
          <X className="size-3.5" />
        </Link>
      )}
    </Form>
  );
}

/** CSV of every report under the current filters (not just this page). */
function ExportButton({ params }: { params: URLSearchParams }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const query = new URLSearchParams();
    for (const k of ["q", "action", "country"]) {
      const v = params.get(k);
      if (v) query.set(k, v);
    }
    setBusy(true);
    try {
      // fetch() inside the admin: App Bridge adds the session token.
      const res = await fetch(`/app/history/export?${query}`);
      if (!res.ok) throw new Error(String(res.status));
      downloadBlob(await res.blob(), "oraken-history.csv");
    } catch {
      toast("Couldn’t export your history. Try again.", { isError: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" onClick={run} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />}
      Export CSV
    </Button>
  );
}

// ================================================
// ROWS
// ================================================

function HistoryRow({ item, index }: { item: AnalysisSummary; index: number }) {
  const fetcher = useFetcher<typeof action>();
  const [confirming, setConfirming] = useState(false);
  const deleting = fetcher.state !== "idle";
  const href = `/app/history/${item.id}`;
  const rerunHref = `/app?keyword=${encodeURIComponent(item.keyword)}&country=${item.country.toLowerCase()}&run=1`;
  const score = Math.max(0, Math.min(100, Math.round(item.overallScore)));
  const risk = item.riskLevel.charAt(0) + item.riskLevel.slice(1).toLowerCase();
  const color = verdictColor(item.action);

  if (deleting) return null; // optimistic removal; loader revalidates afterwards

  const remove = () => {
    setConfirming(false);
    fetcher.submit({ intent: "delete", id: item.id }, { method: "post" });
    // The row is gone (optimistically) before the reply lands, so confirm right away;
    // if the delete fails, revalidation brings the row back.
    toast(`Deleted “${item.keyword}”`);
  };

  return (
    <li
      className={cn(
        ROW_GRID,
        "fade-up group relative border-b px-4 py-3.5 transition-colors last:border-b-0 hover:bg-secondary/40 focus-within:bg-secondary/40 sm:px-6",
        // Verdict-colored rail on the leading edge while the row is hovered or focused.
        "before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-(--row-color) before:opacity-0 before:transition-opacity hover:before:opacity-100 focus-within:before:opacity-100",
        // Keyboard focus on the row link outlines the whole row.
        "has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring/50 has-[a:focus-visible]:ring-inset",
      )}
      style={{
        animationDelay: `${Math.min(index, 12) * 20}ms`,
        ["--row-color" as string]: color,
      }}
    >
      {/* Product: verdict-tinted monogram, name, details */}
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="grid size-9 flex-none place-items-center rounded-[10px] text-sm font-bold uppercase ring-1 ring-inset"
          style={{
            color,
            background: `color-mix(in oklab, ${color} 14%, transparent)`,
            ["--tw-ring-color" as string]: `color-mix(in oklab, ${color} 28%, transparent)`,
          }}
          aria-hidden
        >
          {item.keyword.trim().charAt(0) || "?"}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <Link
            to={href}
            className="truncate text-sm font-semibold outline-none transition-colors after:absolute after:inset-0 group-hover:text-accent-text"
          >
            {item.keyword}
          </Link>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            {countryLabel(item.country)} · {risk} risk
            {item.avgPrice != null &&
              ` · avg ${item.currency ?? ""}${item.avgPrice.toFixed(2)}`}
            <span className="md:hidden">
              {" "}
              · <RelativeTime iso={item.createdAt} />
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <VerdictBadge action={item.action} />
        <span className="text-sm font-bold tabular-nums md:hidden">
          {score}
        </span>
      </div>

      <div className="hidden items-center gap-2.5 md:flex">
        <span className="w-7 text-sm font-semibold tabular-nums">{score}</span>
        <ScoreBar
          value={score}
          color={color}
          className="h-1.5 w-16"
          label={`Overall score ${score} of 100`}
        />
      </div>

      <div className="hidden md:block">
        <ChangeCell item={item} />
      </div>

      <span
        className="hidden text-sm text-muted-foreground tabular-nums md:block"
        title={formatDate(item.createdAt)}
      >
        <RelativeTime iso={item.createdAt} />
      </span>

      <div className="relative z-10 justify-self-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${item.keyword}`}
              className="text-muted-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-[10rem]">
            <DropdownMenuItem asChild>
              <Link to={href}>
                <ExternalLink />
                Open report
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={rerunHref}>
                <RefreshCw />
                Re-run analysis
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setConfirming(true)}
              className="text-destructive [&_svg]:text-destructive"
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="max-w-md">
          <div className="grid gap-2 pr-6">
            <DialogTitle className="text-lg font-semibold">
              Delete this report?
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              The report for “{item.keyword}” ({countryLabel(item.country)})
              will be removed from History. This can’t be undone.
            </DialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={remove}>
              Delete report
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}

/** Score change and verdict change against the previous run of the same keyword + market. */
function ChangeCell({ item }: { item: AnalysisSummary }) {
  const prev = item.previous;
  if (!prev)
    return (
      <span className="inline-flex h-5 items-center rounded-full border border-dashed px-2 text-[11px] font-medium text-muted-foreground">
        First run
      </span>
    );
  const d = Math.round(item.overallScore) - Math.round(prev.overallScore);
  const verdictChanged = prev.action !== item.action;
  return (
    <div
      className="grid gap-0.5 text-xs tabular-nums"
      title={`Compared with ${sinceLabel(prev.createdAt)}`}
    >
      <Delta dir={d > 0 ? "up" : d < 0 ? "down" : "flat"} size={11}>
        <span className="font-semibold">
          {d === 0 ? "±0" : d > 0 ? `+${d}` : `−${-d}`}
        </span>
      </Delta>
      {verdictChanged && (
        <span className="inline-flex min-w-0 items-center gap-1 text-muted-foreground">
          <VerdictDot v={prev.action} />
          {VERDICT_LABEL[prev.action]}
          <span aria-hidden>→</span>
          <VerdictDot v={item.action} />
          <span className="font-semibold text-foreground">
            {VERDICT_LABEL[item.action]}
          </span>
        </span>
      )}
      <span className="sr-only">since {sinceLabel(prev.createdAt)}</span>
    </div>
  );
}

// ================================================
// PIECES
// ================================================

/** Thin 0-100 bar filled with one color (the row's verdict, or the brand accent). */
function ScoreBar({
  value,
  color,
  label,
  className,
}: {
  value: number;
  color: string;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("overflow-hidden rounded-full bg-track", className)}
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          background: color,
        }}
      />
    </div>
  );
}

function VerdictDot({ v }: { v: Verdict }) {
  return (
    <span
      className="size-1.5 flex-none rounded-full"
      style={{ background: verdictColor(v) }}
      aria-hidden
    />
  );
}

function PageLink({
  to,
  disabled,
  children,
}: {
  to: string;
  disabled: boolean;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link to={to}>{children}</Link>
    </Button>
  );
}

function EmptyHistory({ filtered }: { filtered: boolean }) {
  return (
    <CardContent className="grid justify-items-center gap-3 px-6 py-16 text-center">
      <div
        className="grid size-12 place-items-center rounded-[12px] bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] text-accent-text"
        aria-hidden
      >
        {filtered ? (
          <SearchX className="size-5" />
        ) : (
          <HistoryIcon className="size-5" />
        )}
      </div>
      <h2 className="text-base font-semibold">
        {filtered ? "No reports match" : "No reports yet"}
      </h2>
      <p className="max-w-[400px] text-sm text-muted-foreground">
        {filtered
          ? "Try a different search, or clear the filters to see every report."
          : "Run your first analysis and it’s saved here, so you can come back to it or see how a niche changes over time."}
      </p>
      <Button
        asChild
        variant={filtered ? "outline" : "default"}
        size="sm"
        className="mt-1"
      >
        <Link to={filtered ? "/app/history" : "/app"}>
          {filtered ? "Clear filters" : "Analyze a market"}
        </Link>
      </Button>
    </CardContent>
  );
}
