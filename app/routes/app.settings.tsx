/**
 * Oraken: Settings: plan & usage, default market, alerts, data, display.
 *
 * Data comes from services/settings.server.ts. Sections whose backend doesn't
 * exist yet show a "Preview" badge, and saving them reports that nothing was
 * stored. Wire a section up there and flip its `wired` flag; this file
 * shouldn't need to change.
 */

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { AlertTriangle, Bell, Check, CreditCard, Database, Download, Globe, Info, Plus, Settings2, Trash2, X } from "lucide-react";
import { authenticate } from "../shopify.server";
import { getSettings, saveSettings } from "../services/settings.server";
import { PLANS } from "~/lib/plans";
import type { CurrencyPref, RetentionDays, SaveResult, SectionId, SettingsData, SettingsIntent } from "../services/settings.server";
import { COUNTRIES, countryLabel, normalizeCountry } from "~/lib/markets";
import { cn } from "~/lib/utils";
import { KITS, sound, useSoundPrefs } from "~/lib/sound";
import { BrandChart } from "~/components/brand";
import { AppHeader } from "~/components/dashboard/AppHeader";
import { KeywordChip } from "~/components/dashboard/KeywordChip";
import { VerdictBadge } from "~/components/dashboard/history";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Progress } from "~/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Separator } from "~/components/ui/separator";
import { Switch } from "~/components/ui/switch";

// ================================================
// ROUTE HANDLERS
// ================================================

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return getSettings(session.shop, { email: session.onlineAccessInfo?.associated_user?.email ?? null });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  return saveSettings(session.shop, String(form.get("intent")) as SettingsIntent, form);
};

// ================================================
// PAGE
// ================================================

const SECTIONS: { id: SectionId; label: string; icon: ReactNode }[] = [
  { id: "plan", label: "Plan & usage", icon: <CreditCard /> },
  { id: "market", label: "Default market", icon: <Globe /> },
  { id: "alerts", label: "Alerts", icon: <Bell /> },
  { id: "data", label: "Data & history", icon: <Database /> },
  { id: "display", label: "Display", icon: <Settings2 /> },
];

export default function Settings() {
  const s = useLoaderData<typeof loader>();

  return (
    <div className="bg-background text-foreground">
      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <AppHeader />

        <div className="mb-6 grid gap-2">
          <h1 className="text-[32px] leading-10 font-bold tracking-[-0.02em]">Settings</h1>
          <p className="text-muted-foreground">Your plan, defaults for new analyses, alerts and stored data.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
          <nav aria-label="Settings sections" className="lg:sticky lg:top-6 lg:self-start">
            <ul className="flex gap-1 overflow-x-auto lg:flex-col">
              {SECTIONS.map((sec) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4"
                  >
                    {sec.icon}
                    {sec.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="grid min-w-0 gap-6">
            <PlanSection plan={s.plan} usage={s.usage} wired={s.wired.plan} />
            <MarketSection market={s.market} wired={s.wired.market} />
            <AlertsSection alerts={s.alerts} wired={s.wired.alerts} planId={s.plan.current} />
            <DataSection data={s.data} wired={s.wired.data} />
            <DisplaySection display={s.display} wired={s.wired.display} />
          </div>
        </div>
      </main>
    </div>
  );
}

// ================================================
// SHARED PIECES
// ================================================

const dayFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const formatDay = (iso: string) => dayFmt.format(new Date(iso));

function Section({
  id,
  title,
  description,
  wired,
  children,
  footer,
}: {
  id: SectionId;
  title: string;
  description: ReactNode;
  wired: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Card id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 gap-5 shadow-card">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-xl tracking-[-0.01em]">
          <h2 id={`${id}-title`}>{title}</h2>
          {!wired && (
            <Badge variant="outline" title="This section uses placeholder data and doesn't save yet.">
              Preview
            </Badge>
          )}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
      {footer && <CardFooter className="flex flex-wrap items-center justify-end gap-3 border-t pt-5">{footer}</CardFooter>}
    </Card>
  );
}

/** Outcome of the last save in a section. */
function SaveStatus({ result, busy }: { result?: SaveResult; busy: boolean }) {
  if (busy) return <span className="text-sm text-muted-foreground">Saving…</span>;
  if (!result) return null;
  if (!result.ok) {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 text-sm text-destructive">
        <AlertTriangle className="size-4" />
        {result.message}
      </span>
    );
  }
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      {result.persisted ? <Check className="size-4 text-up" /> : <Info className="size-4" />}
      {result.persisted ? "Saved" : result.message}
    </span>
  );
}

function Row({ title, description, control }: { title: ReactNode; description?: ReactNode; control: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="grid gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        {description && <span className="text-sm text-muted-foreground">{description}</span>}
      </div>
      <div className="flex-none">{control}</div>
    </div>
  );
}

function MarketSelect({
  id,
  value,
  onChange,
  disabled,
  className,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-[200px]", className)}>
        <SelectValue>{countryLabel(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {COUNTRIES.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ================================================
// PLAN & USAGE
// ================================================

function PlanSection({
  plan,
  usage,
  wired,
}: {
  plan: SettingsData["plan"];
  usage: SettingsData["usage"];
  wired: boolean;
}) {
  const fetcher = useFetcher<SaveResult>();
  const current = PLANS.find((p) => p.id === plan.current) ?? PLANS[0];
  const currentIndex = PLANS.indexOf(current);
  const pct = usage.limit ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  const left = usage.limit !== null ? Math.max(0, usage.limit - usage.used) : null;

  return (
    <Section
      id="plan"
      title="Plan & usage"
      wired={wired}
      description="Billing goes through Shopify and appears on your Shopify invoice."
    >
      <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="grid content-start gap-4 rounded-lg bg-secondary p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl font-bold tracking-[-0.01em]">{current.name}</span>
            <Badge variant="signal">{plan.status === "trial" ? "Trial" : "Current plan"}</Badge>
          </div>
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="font-semibold tabular-nums">
                {usage.limit !== null ? `${usage.used} of ${usage.limit} analyses used` : `${usage.used} analyses`}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {left !== null ? `${left} left` : "Unlimited"}
              </span>
            </div>
            {usage.limit !== null && (
              <Progress value={pct} aria-label={`${usage.used} of ${usage.limit} analyses used this month`} />
            )}
            <span className="text-xs text-muted-foreground">Resets {formatDay(usage.resetsAt)}</span>
          </div>
          {plan.renewsAt && (
            <span className="text-xs text-muted-foreground">Renews {formatDay(plan.renewsAt)}</span>
          )}
        </div>

        <div className="grid min-w-0 gap-2">
          <span className="text-xs font-medium tracking-[0.01em] text-muted-foreground">Analyses per month</span>
          <BrandChart
            height={180}
            ariaLabel={`Analyses per month: ${usage.months.map((m) => `${monthFmt.format(new Date(`${m.month}-01T00:00:00Z`))} ${m.count}`).join(", ")}`}
            points={usage.months.map((m) => ({
              label: monthFmt.format(new Date(`${m.month}-01T00:00:00Z`)),
              value: m.count,
            }))}
          />
        </div>
      </div>

      <Separator />

      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p, i) => {
          const isCurrent = p.id === current.id;
          return (
            <div
              key={p.id}
              className={cn(
                "flex flex-col gap-4 rounded-lg border p-5",
                isCurrent && "border-primary ring-1 ring-primary",
              )}
            >
              <div className="grid gap-1">
                <span className="text-sm font-semibold">{p.name}</span>
                <span className="text-2xl font-bold tabular-nums">
                  {p.priceMonthly === 0 ? "Free" : `$${p.priceMonthly}`}
                  {p.priceMonthly > 0 && <span className="text-sm font-medium text-muted-foreground"> / month</span>}
                </span>
              </div>
              <ul className="grid gap-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 flex-none text-up" />
                    {f}
                  </li>
                ))}
              </ul>
              <fetcher.Form method="post" className="mt-auto">
                <input type="hidden" name="intent" value="change-plan" />
                <input type="hidden" name="plan" value={p.id} />
                <Button
                  type="submit"
                  variant={isCurrent ? "outline" : i > currentIndex ? "default" : "outline"}
                  className="w-full"
                  disabled={isCurrent || fetcher.state !== "idle"}
                >
                  {isCurrent ? "Current plan" : i > currentIndex ? `Upgrade to ${p.name}` : `Switch to ${p.name}`}
                </Button>
              </fetcher.Form>
            </div>
          );
        })}
      </div>
      <SaveStatus result={fetcher.data} busy={fetcher.state !== "idle"} />
    </Section>
  );
}

// ================================================
// DEFAULT MARKET
// ================================================

function MarketSection({ market, wired }: { market: SettingsData["market"]; wired: boolean }) {
  const fetcher = useFetcher<SaveResult>();
  const [mode, setMode] = useState(market.mode);
  const [fixed, setFixed] = useState(market.fixed ?? market.autoResolved);
  const busy = fetcher.state !== "idle";

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="market" />
      <input type="hidden" name="fixed" value={fixed} />
      <Section
        id="market"
        title="Default market"
        wired={wired}
        description="The market the Analyze page starts on. You can still change it for any single analysis."
        footer={
          <>
            <SaveStatus result={fetcher.data} busy={busy} />
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </>
        }
      >
        <fieldset className="grid gap-3">
          <legend className="sr-only">Default market</legend>
          <RadioCard
            name="mode"
            value="auto"
            checked={mode === "auto"}
            onChange={() => setMode("auto")}
            title="Automatic"
            description={
              <>
                Your last market, or your store&apos;s country if you haven&apos;t run an analysis yet. Right now:{" "}
                <strong className="font-semibold text-foreground">{countryLabel(market.autoResolved)}</strong>.
              </>
            }
          />
          <RadioCard
            name="mode"
            value="fixed"
            checked={mode === "fixed"}
            onChange={() => setMode("fixed")}
            title="Always start on"
            description="Use the same market every time."
            control={
              <MarketSelect
                id="fixed-market"
                value={fixed}
                onChange={(v) => {
                  setFixed(v);
                  setMode("fixed");
                }}
              />
            }
          />
        </fieldset>
      </Section>
    </fetcher.Form>
  );
}

function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  control,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  description: ReactNode;
  control?: ReactNode;
}) {
  const id = `${name}-${value}`;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-lg border p-4 transition-colors",
        checked && "border-primary bg-secondary",
      )}
    >
      <input
        type="radio"
        id={id}
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="size-4 flex-none accent-primary"
      />
      <label htmlFor={id} className="grid min-w-[200px] flex-1 cursor-pointer gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{description}</span>
      </label>
      {control}
    </div>
  );
}

// ================================================
// ALERTS
// ================================================

function AlertsSection({
  alerts,
  wired,
  planId,
}: {
  alerts: SettingsData["alerts"];
  wired: boolean;
  planId: SettingsData["plan"]["current"];
}) {
  const prefs = useFetcher<SaveResult>();
  const watch = useFetcher<SaveResult>();
  const [verdictChange, setVerdictChange] = useState(alerts.verdictChange);
  const [tariffNews, setTariffNews] = useState(alerts.tariffNews);
  const [weeklyDigest, setWeeklyDigest] = useState(alerts.weeklyDigest);
  // "Track this keyword" on a report links here with ?watch=&country= to pre-fill the form.
  const [params] = useSearchParams();
  const [newKeyword, setNewKeyword] = useState(params.get("watch") ?? "");
  const [newCountry, setNewCountry] = useState(
    normalizeCountry(params.get("country")) ?? alerts.suggestions[0]?.country ?? COUNTRIES[0].value,
  );
  useEffect(() => {
    if (params.get("watch")) document.getElementById("watch-keyword")?.focus({ preventScroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const locked = planId === "free";
  const busy = prefs.state !== "idle";

  const addWatch = (keyword: string, country: string) =>
    watch.submit({ intent: "watch-add", keyword, country }, { method: "post" });

  return (
    <Section
      id="alerts"
      title="Alerts"
      wired={wired}
      description={
        <>
          Watch keywords and we&apos;ll re-check them daily. Emails go to{" "}
          <strong className="font-semibold text-foreground">{alerts.email ?? "the store owner's email"}</strong>.
        </>
      }
    >
      {locked && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-4 py-3 text-sm">
          <span>Alerts are included in Growth and Pro.</span>
          <Button asChild size="sm" variant="outline">
            <a href="#plan">See plans</a>
          </Button>
        </div>
      )}

      <prefs.Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="alerts" />
        <input type="hidden" name="verdictChange" value={String(verdictChange)} />
        <input type="hidden" name="tariffNews" value={String(tariffNews)} />
        <input type="hidden" name="weeklyDigest" value={String(weeklyDigest)} />
        <Row
          title={<label htmlFor="alert-verdict">Verdict changes</label>}
          description="When a watched keyword moves between Enter, Wait and Avoid."
          control={<Switch id="alert-verdict" checked={verdictChange} onCheckedChange={setVerdictChange} />}
        />
        <Row
          title={<label htmlFor="alert-tariff">Tariff and regulation news</label>}
          description="High-severity alerts for your watched keywords' markets."
          control={<Switch id="alert-tariff" checked={tariffNews} onCheckedChange={setTariffNews} />}
        />
        <Row
          title={
            <span className="inline-flex items-center gap-2">
              <label htmlFor="alert-digest">Weekly digest</label>
              <Badge variant="outline">Pro</Badge>
            </span>
          }
          description="A Monday summary of every watched keyword."
          control={<Switch id="alert-digest" checked={weeklyDigest} onCheckedChange={setWeeklyDigest} />}
        />
        <div className="flex flex-wrap items-center justify-end gap-3">
          <SaveStatus result={prefs.data} busy={busy} />
          <Button type="submit" variant="outline" disabled={busy}>
            Save alert settings
          </Button>
        </div>
      </prefs.Form>

      <Separator />

      <div className="grid gap-3">
        <h3 className="text-sm font-semibold">Watched keywords</h3>
        {alerts.watched.length > 0 ? (
          <ul className="grid divide-y rounded-lg border">
            {alerts.watched.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 truncate font-semibold">{w.keyword}</span>
                <span className="text-xs text-muted-foreground">{countryLabel(w.country)}</span>
                {w.lastAction && <VerdictBadge action={w.lastAction} />}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {w.lastCheckedAt ? `Checked ${formatDay(w.lastCheckedAt)}` : "Not checked yet"}
                </span>
                <watch.Form method="post">
                  <input type="hidden" name="intent" value="watch-remove" />
                  <input type="hidden" name="id" value={w.id} />
                  <Button type="submit" variant="ghost" size="icon-sm" aria-label={`Stop watching ${w.keyword}`}>
                    <X />
                  </Button>
                </watch.Form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">You aren&apos;t watching any keywords yet.</p>
        )}

        {alerts.suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Watch a recent search</span>
            {alerts.suggestions.map((r) => (
              <KeywordChip
                key={`${r.keyword}|${r.country}`}
                onClick={() => addWatch(r.keyword, r.country)}
                disabled={watch.state !== "idle"}
                title={`Watch "${r.keyword}" in ${countryLabel(r.country)}`}
              >
                <Plus className="inline size-3" /> {r.keyword}{" "}
                <span className="font-medium text-muted-foreground">({r.country.toUpperCase()})</span>
              </KeywordChip>
            ))}
          </div>
        )}

        <form
          className="grid items-end gap-3 sm:grid-cols-[1fr_200px_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (newKeyword.trim().length < 2) return;
            addWatch(newKeyword.trim(), newCountry);
            setNewKeyword("");
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="watch-keyword">Keyword</Label>
            <Input
              id="watch-keyword"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              placeholder="e.g. yoga mat"
              autoComplete="off"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="watch-country">Market</Label>
            <MarketSelect id="watch-country" value={newCountry} onChange={setNewCountry} className="w-full" />
          </div>
          <Button type="submit" variant="outline" disabled={newKeyword.trim().length < 2 || watch.state !== "idle"}>
            <Plus />
            Watch
          </Button>
        </form>
        <SaveStatus result={watch.data} busy={watch.state !== "idle"} />
      </div>
    </Section>
  );
}

// ================================================
// DATA & HISTORY
// ================================================

const RETENTION: { value: RetentionDays; label: string }[] = [
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "1 year" },
  { value: 0, label: "Forever" },
];

function DataSection({ data, wired }: { data: SettingsData["data"]; wired: boolean }) {
  const retention = useFetcher<SaveResult>();
  const exporter = useFetcher<SaveResult>();
  const clearer = useFetcher<SaveResult>();
  const [days, setDays] = useState<RetentionDays>(data.retentionDays);
  const [confirming, setConfirming] = useState(false);
  const reports = `${data.reportCount.toLocaleString("en-US")} saved ${data.reportCount === 1 ? "report" : "reports"}`;

  return (
    <Section
      id="data"
      title="Data & history"
      wired={wired}
      description="Saved reports are visible to your store only."
    >
      <p className="text-sm tabular-nums">
        <strong className="font-semibold">{reports}</strong>
        {data.oldestReport && <span className="text-muted-foreground"> · oldest from {formatDay(data.oldestReport)}</span>}
      </p>

      <retention.Form method="post" className="grid gap-3">
        <input type="hidden" name="intent" value="retention" />
        <input type="hidden" name="days" value={days} />
        <Row
          title={<label htmlFor="retention">Keep reports for</label>}
          description="Older reports are deleted automatically."
          control={
            <Select value={String(days)} onValueChange={(v) => setDays(Number(v) as RetentionDays)}>
              <SelectTrigger id="retention" className="w-[160px]">
                <SelectValue>{RETENTION.find((r) => r.value === days)?.label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {RETENTION.map((r) => (
                  <SelectItem key={r.value} value={String(r.value)}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
        <div className="flex flex-wrap items-center justify-end gap-3">
          <SaveStatus result={retention.data} busy={retention.state !== "idle"} />
          <Button type="submit" variant="outline" disabled={retention.state !== "idle"}>
            Save
          </Button>
        </div>
      </retention.Form>

      <Separator />

      <Row
        title="Export history"
        description="Download every saved report's summary as a CSV file."
        control={
          <exporter.Form method="post">
            <input type="hidden" name="intent" value="export" />
            <Button type="submit" variant="outline" disabled={data.reportCount === 0 || exporter.state !== "idle"}>
              <Download />
              Export CSV
            </Button>
          </exporter.Form>
        }
      />
      <SaveStatus result={exporter.data} busy={exporter.state !== "idle"} />

      <Separator />

      <div className="grid gap-3 rounded-lg border border-destructive/40 p-4">
        <Row
          title="Delete all history"
          description="Permanently removes every saved report. This can't be undone."
          control={
            !confirming && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                disabled={data.reportCount === 0}
                onClick={() => setConfirming(true)}
              >
                <Trash2 />
                Delete all
              </Button>
            )
          }
        />
        {confirming && (
          <clearer.Form
            method="post"
            className="flex flex-wrap items-center justify-end gap-3"
            onSubmit={() => setConfirming(false)}
          >
            <input type="hidden" name="intent" value="clear-history" />
            <span role="alert" className="mr-auto text-sm font-semibold">
              Delete {reports}?
            </span>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Delete {reports}
            </Button>
          </clearer.Form>
        )}
        <SaveStatus result={clearer.data} busy={clearer.state !== "idle"} />
      </div>
    </Section>
  );
}

// ================================================
// DISPLAY
// ================================================

const CURRENCIES: { value: CurrencyPref; label: string }[] = [
  { value: "auto", label: "Match the market" },
  { value: "USD", label: "US dollar (USD)" },
  { value: "EUR", label: "Euro (EUR)" },
  { value: "GBP", label: "British pound (GBP)" },
  { value: "CAD", label: "Canadian dollar (CAD)" },
  { value: "AUD", label: "Australian dollar (AUD)" },
];

function DisplaySection({ display, wired }: { display: SettingsData["display"]; wired: boolean }) {
  const fetcher = useFetcher<SaveResult>();
  const [currency, setCurrency] = useState<CurrencyPref>(display.currency);
  const busy = fetcher.state !== "idle";
  const soundPrefs = useSoundPrefs();

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="display" />
      <input type="hidden" name="currency" value={currency} />
      <Section
        id="display"
        title="Display"
        wired={wired}
        description="How prices appear in reports, and whether the app plays sound."
        footer={
          <>
            <SaveStatus result={fetcher.data} busy={busy} />
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </>
        }
      >
        <Row
          title={<label htmlFor="currency">Currency</label>}
          description="“Match the market” shows prices as the market lists them."
          control={
            <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyPref)}>
              <SelectTrigger id="currency" className="w-[220px]">
                <SelectValue>{CURRENCIES.find((c) => c.value === currency)?.label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
        <Separator />
        <Row
          title={<label htmlFor="sound">Sound effects</label>}
          description="A soft click on buttons, a swell when an analysis starts, and a chord when the verdict lands. Saved on this device."
          control={
            <Switch
              id="sound"
              data-silent
              checked={soundPrefs.enabled}
              onCheckedChange={(on) => {
                soundPrefs.setEnabled(on);
                if (on) sound.reveal("ENTER");
              }}
            />
          }
        />
        {KITS.length > 1 && (
          <Row
            title={<label htmlFor="sound-kit">Sound kit</label>}
            description={KITS.find((k) => k.id === soundPrefs.kit)?.description}
            control={
              <Select
                value={soundPrefs.kit}
                disabled={!soundPrefs.enabled}
                onValueChange={(id) => {
                  soundPrefs.setKit(id);
                  sound.reveal("ENTER");
                }}
              >
                <SelectTrigger id="sound-kit" className="w-[220px]">
                  <SelectValue>{KITS.find((k) => k.id === soundPrefs.kit)?.name}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {KITS.map((k) => (
                    <SelectItem key={k.id} value={k.id}>
                      {k.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        )}
      </Section>
    </fetcher.Form>
  );
}
