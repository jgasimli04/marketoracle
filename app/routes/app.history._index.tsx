/**
 * MarketOracle — History of past analyses for the current shop.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, useFetcher, useLoaderData, useNavigate, useNavigation, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, Columns3, Search, Trash2, X } from "lucide-react";
import { authenticate } from "../shopify.server";
import { MAX_COMPARE, deleteAnalysis, listAnalyses, listCountries } from "../services/history.server";
import type { AnalysisSummary, Verdict } from "../services/history.server";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { VerdictBadge, countryLabel, formatDate } from "~/components/dashboard/history";
import { Delta, ScoreRing } from "~/components/brand";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { normalizeCountry } from "~/lib/markets";
import { sinceLabel } from "~/lib/diff";
import { cn } from "~/lib/utils";

const VERDICTS: Verdict[] = ["ENTER", "WAIT", "AVOID"];

// ================================================
// ROUTE HANDLERS
// ================================================

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const q = url.searchParams.get("q")?.trim() || undefined;
  const actionParam = url.searchParams.get("action")?.toUpperCase();
  const action = VERDICTS.includes(actionParam as Verdict) ? (actionParam as Verdict) : undefined;
  const country = normalizeCountry(url.searchParams.get("country")) ?? undefined;
  const page = Number(url.searchParams.get("page")) || 1;

  const [list, countries] = await Promise.all([
    listAnalyses(session.shop, { q, action, country, page }),
    listCountries(session.shop),
  ]);
  return { ...list, countries, maxCompare: MAX_COMPARE };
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

export default function History() {
  const { items, total, page, pageCount, countries, maxCompare } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const activeVerdict = params.get("action")?.toUpperCase() ?? "";
  const activeCountry = normalizeCountry(params.get("country")) ?? "";
  const isFiltered = Boolean(q || activeVerdict || activeCountry);

  // Reports picked for Compare. Kept across filter and page changes so niches from
  // different markets or pages can go side by side.
  const [selected, setSelected] = useState<{ id: string; keyword: string }[]>([]);
  const toggle = (item: AnalysisSummary) =>
    setSelected((cur) =>
      cur.some((s) => s.id === item.id)
        ? cur.filter((s) => s.id !== item.id)
        : cur.length >= maxCompare
          ? cur
          : [...cur, { id: item.id, keyword: item.keyword }],
    );
  const compareHref = `/app/history/compare?${selected.map((s) => `ids=${encodeURIComponent(s.id)}`).join("&")}`;
  const isLoading = navigation.state === "loading" && navigation.location?.pathname === "/app/history";

  const hrefWith = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    return s ? `/app/history?${s}` : "/app/history";
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-1">
            <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em]">History</h1>
            <p className="text-muted-foreground tabular-nums">
              {total === 0 && !isFiltered
                ? "Every report you run is saved here."
                : `${total.toLocaleString("en-US")} ${total === 1 ? "report" : "reports"}${isFiltered ? " match" : ""}`}
            </p>
          </div>
          <Button asChild>
            <Link to="/app">New analysis</Link>
          </Button>
        </div>

        <Card className="gap-0 py-0 shadow-card">
          {/* Filters */}
          <div className="flex flex-col gap-4 border-b p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <Form method="get" role="search" className="flex w-full max-w-[360px] items-center gap-2">
              {activeVerdict && <input type="hidden" name="action" value={activeVerdict} />}
              {activeCountry && <input type="hidden" name="country" value={activeCountry} />}
              <Label htmlFor="history-q" className="sr-only">
                Search products
              </Label>
              <div className="relative w-full">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="history-q"
                  name="q"
                  defaultValue={q}
                  key={q}
                  placeholder="Search products"
                  className="pl-9"
                  autoComplete="off"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </Form>

            <div className="flex flex-wrap items-center gap-3">
            {countries.length > 1 && (
              <Select
                value={activeCountry || "all"}
                onValueChange={(v) => navigate(hrefWith({ country: v === "all" ? null : v, page: null }))}
              >
                <SelectTrigger size="sm" aria-label="Filter by market" className="min-w-[150px]">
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
            <nav aria-label="Filter by signal" className="flex flex-wrap gap-1.5">
              {["", ...VERDICTS].map((v) => {
                const active = activeVerdict === v;
                return (
                  <Button
                    key={v || "all"}
                    asChild
                    size="sm"
                    variant={active ? "secondary" : "ghost"}
                    className={cn(active && "font-bold")}
                  >
                    <Link to={hrefWith({ action: v || null, page: null })} aria-current={active ? "page" : undefined}>
                      {v ? v.charAt(0) + v.slice(1).toLowerCase() : "All"}
                    </Link>
                  </Button>
                );
              })}
            </nav>
            </div>
          </div>

          {items.length === 0 ? (
            <EmptyHistory filtered={isFiltered} />
          ) : (
            <div className={cn("transition-opacity", isLoading && "opacity-60")} aria-busy={isLoading}>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 pr-0 pl-6">
                      <span className="sr-only">Select to compare</span>
                    </TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Signal</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead>Since last run</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead className="text-right">Avg price</TableHead>
                    <TableHead>Analyzed</TableHead>
                    <TableHead className="pr-6">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <HistoryRow
                      key={item.id}
                      item={item}
                      selected={selected.some((s) => s.id === item.id)}
                      selectionFull={selected.length >= maxCompare}
                      onToggle={() => toggle(item)}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pageCount > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm sm:px-6"
            >
              <span className="text-muted-foreground tabular-nums">
                Page {page} of {pageCount}
              </span>
              <div className="flex gap-2">
                <PageLink to={hrefWith({ page: String(page - 1) })} disabled={page <= 1} label="Previous">
                  <ChevronLeft />
                </PageLink>
                <PageLink to={hrefWith({ page: String(page + 1) })} disabled={page >= pageCount} label="Next">
                  <ChevronRight />
                </PageLink>
              </div>
            </nav>
          )}
        </Card>

        {selected.length > 0 && (
          <div
            role="region"
            aria-label="Compare reports"
            className="sticky bottom-4 z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center gap-3 rounded-full border bg-card py-2 pr-2 pl-4 shadow-card"
          >
            <span className="text-sm tabular-nums">
              <span className="font-semibold">{selected.length}</span> of {maxCompare} selected
              <span className="hidden text-muted-foreground sm:inline">
                {" "}
                · {selected.map((s) => s.keyword).join(", ")}
              </span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
              <X />
              Clear
            </Button>
            {selected.length >= 2 ? (
              <Button asChild size="sm">
                <Link to={compareHref}>
                  <Columns3 />
                  Compare
                </Link>
              </Button>
            ) : (
              <Button size="sm" disabled title="Pick at least 2 reports">
                <Columns3 />
                Compare
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// ================================================
// PIECES
// ================================================

function HistoryRow({
  item,
  selected,
  selectionFull,
  onToggle,
}: {
  item: AnalysisSummary;
  selected: boolean;
  selectionFull: boolean;
  onToggle: () => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const deleting = fetcher.state !== "idle";
  const href = `/app/history/${item.id}`;

  if (deleting) return null; // optimistic removal; loader revalidates afterwards

  return (
    <TableRow className="group relative" data-state={selected ? "selected" : undefined}>
      <TableCell className="w-10 pr-0 pl-6">
        <input
          type="checkbox"
          checked={selected}
          disabled={!selected && selectionFull}
          onChange={onToggle}
          aria-label={`Compare ${item.keyword} (${countryLabel(item.country)})`}
          title={!selected && selectionFull ? "You can compare up to 3 reports" : undefined}
          className="relative z-10 size-4 cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
        />
      </TableCell>
      <TableCell className="max-w-[280px]">
        <Link
          to={href}
          className="block truncate font-semibold outline-none after:absolute after:inset-0 hover:text-accent-text focus-visible:underline"
        >
          {item.keyword}
        </Link>
        <span className="text-xs text-muted-foreground">{countryLabel(item.country)}</span>
      </TableCell>
      <TableCell>
        <VerdictBadge action={item.action} />
      </TableCell>
      <TableCell className="text-right">
        <span className="inline-flex justify-end">
          <ScoreRing value={item.overallScore} size={36} stroke={3} label="Overall score" />
        </span>
      </TableCell>
      <TableCell>
        <ChangeCell item={item} />
      </TableCell>
      <TableCell>
        <Badge variant="outline">{item.riskLevel.charAt(0) + item.riskLevel.slice(1).toLowerCase()}</Badge>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {item.avgPrice != null ? `${item.currency ?? ""}${item.avgPrice.toFixed(2)}` : <span className="text-muted-foreground">—</span>}
      </TableCell>
      <TableCell className="text-muted-foreground tabular-nums">
        <time dateTime={item.createdAt} suppressHydrationWarning>
          {formatDate(item.createdAt)}
        </time>
      </TableCell>
      <TableCell className="pr-6 text-right">
        <fetcher.Form
          method="post"
          className="relative z-10"
          onSubmit={(e) => {
            if (!window.confirm(`Delete the report for “${item.keyword}”? This can’t be undone.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="id" value={item.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete report for ${item.keyword}`}
            className="text-muted-foreground opacity-100 hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <Trash2 />
          </Button>
        </fetcher.Form>
      </TableCell>
    </TableRow>
  );
}

const VERDICT_LABEL: Record<Verdict, string> = { ENTER: "Enter", WAIT: "Wait", AVOID: "Avoid" };

/** Score change and verdict change against the previous run of the same keyword + market. */
function ChangeCell({ item }: { item: AnalysisSummary }) {
  const prev = item.previous;
  if (!prev) return <span className="text-xs text-muted-foreground">First run</span>;
  const d = Math.round(item.overallScore) - Math.round(prev.overallScore);
  const verdictChanged = prev.action !== item.action;
  return (
    <div className="grid gap-0.5 text-xs tabular-nums" title={`Compared with ${sinceLabel(prev.createdAt)}`}>
      <Delta dir={d > 0 ? "up" : d < 0 ? "down" : "flat"} size={11}>
        <span className="font-semibold">{d === 0 ? "\u00b10" : d > 0 ? `+${d}` : `\u2212${-d}`}</span>
      </Delta>
      {verdictChanged && (
        <span className="text-muted-foreground">
          {VERDICT_LABEL[prev.action]} → <span className="font-semibold text-foreground">{VERDICT_LABEL[item.action]}</span>
        </span>
      )}
      <span className="sr-only">since {sinceLabel(prev.createdAt)}</span>
    </div>
  );
}

function PageLink({
  to,
  disabled,
  label,
  children,
}: {
  to: string;
  disabled: boolean;
  label: string;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <Button variant="outline" size="icon-sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon-sm">
      <Link to={to} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}

function EmptyHistory({ filtered }: { filtered: boolean }) {
  return (
    <CardContent className="grid items-center gap-6 py-10 sm:grid-cols-[160px_1fr]">
      <div className="bg-pattern h-24 rounded-xl sm:h-32" aria-hidden />
      <div className="grid justify-items-start gap-2">
        <h2 className="text-xl font-semibold tracking-[-0.01em]">
          {filtered ? "No reports match" : "No reports yet"}
        </h2>
        <p className="max-w-[520px] text-sm text-muted-foreground">
          {filtered
            ? "Try a different search or clear the filters."
            : "Run your first analysis and it will be saved here, so you can come back to it or compare how a niche changes over time."}
        </p>
        <Button asChild variant={filtered ? "outline" : "default"} size="sm" className="mt-2">
          <Link to={filtered ? "/app/history" : "/app"}>{filtered ? "Clear filters" : "Analyze a market"}</Link>
        </Button>
      </div>
    </CardContent>
  );
}
