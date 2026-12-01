/**
 * Actions on a report: track the keyword, export (PDF, CSV), share a read-only link,
 * and the copy button used across the listing kit.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useFetcher } from "react-router";
import { Bell, BellRing, Check, Copy, Download, ExternalLink, FileSpreadsheet, FileText, Link2, Loader2 } from "lucide-react";
import type { ComprehensiveAnalysis } from "~/services/analyze.server";
import type { WatchState } from "~/routes/app.watchlist";
import type { ShareState } from "~/routes/app.reports.$id.share";
import { copyText, downloadBlob, toast } from "~/lib/browser";
import { reportCsv, reportFileStem } from "~/lib/listing";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { useReadOnly } from "./reportView";

type Analysis = ComprehensiveAnalysis;

// ================================================
// TOOLBAR
// ================================================

export interface ReportActionsProps {
  analysis: Analysis;
  /** Saved report id. Undefined while a fresh report is still being saved; null if saving failed. */
  analysisId?: string | null;
  /** Live share link, when the saved report already has one. */
  shareUrl?: string | null;
}

export function ReportActions({ analysis, analysisId, shareUrl }: ReportActionsProps) {
  if (useReadOnly()) return null;
  return (
    <>
      <TrackButton keyword={analysis.meta.keyword} country={analysis.meta.country} />
      <ExportMenu analysis={analysis} analysisId={analysisId} />
      <ShareButton analysisId={analysisId} initialUrl={shareUrl ?? null} />
    </>
  );
}

/** Says why a saved-report action isn't available yet. */
function savedHint(analysisId: string | null | undefined) {
  if (analysisId === undefined) return "Available once the report is saved";
  if (analysisId === null) return "This report couldn't be saved, so it can't be exported as a PDF or shared";
  return null;
}

// ================================================
// COPY
// ================================================

export function CopyButton({
  text,
  label,
  children,
  className,
  size = "icon-xs",
  variant = "ghost",
}: {
  /** What to copy; a function is called on click, so building it can wait until then. */
  text: string | (() => string);
  /** Accessible name, and the tooltip for icon-only buttons. */
  label: string;
  children?: ReactNode;
  className?: string;
  size?: "icon-xs" | "icon-sm" | "xs" | "sm";
  variant?: "ghost" | "outline";
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(typeof text === "function" ? text() : text);
    setState(ok ? "copied" : "failed");
    if (ok) toast("Copied");
    else toast("Couldn't copy. Select the text and copy it instead.", { isError: true });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  };

  const icon = state === "copied" ? <Check className="text-up" /> : <Copy />;
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={onClick}
      aria-label={children ? undefined : label}
      title={children ? undefined : label}
      className={cn("text-muted-foreground hover:text-foreground", className)}
    >
      {icon}
      {children && <span>{state === "copied" ? "Copied" : children}</span>}
      <span className="sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : ""}
      </span>
    </Button>
  );
}

// ================================================
// TRACK KEYWORD
// ================================================

export function TrackButton({
  keyword,
  country,
  size = "sm",
  className,
}: {
  keyword: string;
  country: string;
  size?: "sm" | "default";
  className?: string;
}) {
  const c = country.toLowerCase();
  // Keyed per keyword + market so every Track button for the same keyword shares one state.
  const fetcher = useFetcher<WatchState>({ key: `watch|${keyword.toLowerCase()}|${c}` });
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current || fetcher.data || fetcher.state !== "idle") return;
    loaded.current = true;
    fetcher.load(`/app/watchlist?keyword=${encodeURIComponent(keyword)}&country=${encodeURIComponent(c)}`);
  }, [fetcher, keyword, c]);

  const busy = fetcher.state !== "idle";
  // Optimistic: show the state being submitted.
  const pendingIntent = fetcher.formData?.get("intent");
  const watchedId = fetcher.data?.watchedId ?? null;
  const watching = pendingIntent ? pendingIntent === "add" : watchedId !== null;

  // Toast once the server answers, so a failed add never shows "Tracking" first.
  const submitted = useRef<"add" | "remove" | null>(null);
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || !submitted.current) return;
    const intent = submitted.current;
    submitted.current = null;
    if (!fetcher.data.ok) toast(fetcher.data.message ?? "Couldn't update your watchlist.", { isError: true });
    else if (intent === "add") toast(`Tracking “${keyword}”`);
    else toast(`Stopped tracking “${keyword}”`);
  }, [fetcher.state, fetcher.data, keyword]);

  const toggle = () => {
    if (watching && watchedId) {
      submitted.current = "remove";
      fetcher.submit({ intent: "remove", id: watchedId }, { method: "post", action: "/app/watchlist" });
    } else {
      submitted.current = "add";
      fetcher.submit({ intent: "add", keyword, country: c }, { method: "post", action: "/app/watchlist" });
    }
  };

  return (
    <Button
      type="button"
      variant={watching ? "secondary" : "outline"}
      size={size}
      onClick={toggle}
      disabled={!fetcher.data && busy}
      aria-pressed={watching}
      title={watching ? "Tracking. Click to stop." : "Add to your watchlist"}
      className={className}
    >
      {watching ? <BellRing className="text-accent-text" /> : <Bell />}
      {watching ? "Tracking" : "Track keyword"}
    </Button>
  );
}

// ================================================
// EXPORT
// ================================================

function ExportMenu({ analysis, analysisId }: { analysis: Analysis; analysisId?: string | null }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfHint = savedHint(analysisId);

  const downloadPdf = async () => {
    if (!analysisId) return;
    setPdfBusy(true);
    try {
      // App Bridge adds the session token to same-origin fetches.
      const res = await fetch(`/app/reports/${encodeURIComponent(analysisId)}/pdf`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      downloadBlob(await res.blob(), `${reportFileStem(analysis)}.pdf`);
    } catch (err) {
      console.error("PDF export failed:", err);
      toast("The PDF couldn't be created. Please try again.", { isError: true });
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadCsv = () => {
    // BOM so Excel reads the file as UTF-8 (currency signs, accented keywords).
    const blob = new Blob(["﻿", reportCsv(analysis)], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, `${reportFileStem(analysis)}.csv`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={pdfBusy}>
          {pdfBusy ? <Loader2 className="animate-spin" /> : <Download />}
          {pdfBusy ? "Preparing PDF…" : "Export"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Download this report</DropdownMenuLabel>
        <DropdownMenuItem onSelect={downloadPdf} disabled={!analysisId}>
          <FileText />
          <span className="grid gap-0.5">
            <span className="font-medium">PDF report</span>
            <span className="text-xs text-muted-foreground">{pdfHint ?? "Branded, ready to send"}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={downloadCsv}>
          <FileSpreadsheet />
          <span className="grid gap-0.5">
            <span className="font-medium">CSV spreadsheet</span>
            <span className="text-xs text-muted-foreground">Every figure, one row each</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ================================================
// SHARE
// ================================================

function ShareButton({ analysisId, initialUrl }: { analysisId?: string | null; initialUrl: string | null }) {
  const fetcher = useFetcher<ShareState>();
  const inputId = useId();
  const hint = savedHint(analysisId);
  const busy = fetcher.state !== "idle";
  const url = fetcher.data ? fetcher.data.url : initialUrl;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.ok) {
      toast(fetcher.data.message ?? "Sharing failed.", { isError: true });
    }
  }, [fetcher.state, fetcher.data]);

  const submit = (intent: "create" | "revoke") =>
    analysisId &&
    fetcher.submit({ intent }, { method: "post", action: `/app/reports/${encodeURIComponent(analysisId)}/share` });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={!analysisId} title={hint ?? undefined}>
          <Link2 />
          {url ? "Shared" : "Share"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-[340px] gap-3">
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold">Read-only link</h3>
          <p className="text-sm text-muted-foreground">
            Anyone with the link can view this report, for example a partner or supplier. They can&apos;t run analyses or
            see your other reports.
          </p>
        </div>
        {url ? (
          <>
            <div className="flex items-center gap-2">
              <label htmlFor={inputId} className="sr-only">
                Share link
              </label>
              <Input id={inputId} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="h-9 text-xs" />
              <CopyButton text={url} label="Copy link" size="icon-sm" variant="outline" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button asChild variant="link" size="sm" className="px-0">
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  Open
                </a>
              </Button>
              <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={busy} onClick={() => submit("revoke")}>
                Stop sharing
              </Button>
            </div>
          </>
        ) : (
          <Button type="button" size="sm" className="w-fit" disabled={busy} onClick={() => submit("create")}>
            {busy ? <Loader2 className="animate-spin" /> : <Link2 />}
            Create link
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
