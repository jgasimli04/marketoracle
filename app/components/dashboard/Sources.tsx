/**
 * Trust details shared by the report cards: where each number came from and how
 * fresh it is ("Prices via Google Shopping · checked 3 min ago"), the standing
 * "Signals, not guarantees." caveat, and notices for sources that didn't answer.
 */
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { CircleAlert } from "lucide-react";
import { DISCLAIMER, SOURCE_INFO } from "~/lib/report";
import type { SourceCheck, SourceChecks, SourceKey } from "~/lib/report";
import { cn } from "~/lib/utils";
import { useReadOnly } from "./reportView";

// ================================================
// RELATIVE TIME
// ================================================

const absolute = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** "just now", "3 min ago", "2 h ago", "yesterday", "4 days ago", then a date. */
export function relativeTime(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return `on ${absolute.format(new Date(iso))}`;
}

/** Keeps "3 min ago" current while the report stays open. */
function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function RelativeTime({ iso }: { iso: string }) {
  const now = useNow();
  return (
    // Server and browser clocks differ by a few seconds; the browser's wins.
    <time dateTime={iso} title={absolute.format(new Date(iso))} suppressHydrationWarning>
      {relativeTime(iso, now)}
    </time>
  );
}

// ================================================
// ATTRIBUTION
// ================================================

/**
 * One attribution line for a card: "Prices via Google Shopping · checked 3 min ago".
 * Several keys share one line: "Listings via Google Shopping · Search via Google Search".
 */
export function SourceLine({
  sources,
  className,
}: {
  sources: { key: SourceKey; check?: SourceCheck; what?: string }[];
  className?: string;
}) {
  return (
    <p className={cn("mt-auto text-xs text-muted-foreground", className)}>
      {sources.map(({ key, check, what }, i) => (
        <span key={key}>
          {i > 0 && " · "}
          {what ?? SOURCE_INFO[key].what} via {SOURCE_INFO[key].via}
          {check &&
            (check.ok ? (
              <>
                {" "}
                · checked <RelativeTime iso={check.checkedAt} />
              </>
            ) : (
              " · unavailable right now"
            ))}
        </span>
      ))}
    </p>
  );
}

/** Report-wide line: who supplies what, and when each source was last checked. */
export function SourcesSummary({ sources }: { sources: SourceChecks }) {
  const keys: SourceKey[] = ["news", "shopping", "search"];
  return (
    <p className="text-xs text-muted-foreground">
      {keys.map((k, i) => (
        <span key={k}>
          {i > 0 && " · "}
          {SOURCE_INFO[k].what} via {SOURCE_INFO[k].via}
        </span>
      ))}
      <br />
      {keys.map((k, i) => (
        <span key={k}>
          {i > 0 && " · "}
          {SOURCE_INFO[k].what}{" "}
          {sources[k].ok ? (
            <>
              checked <RelativeTime iso={sources[k].checkedAt} />
            </>
          ) : (
            "unavailable"
          )}
        </span>
      ))}
    </p>
  );
}

// ================================================
// CAVEATS
// ================================================

/** Path of the scoring explainer: in-app for merchants, public for shared reports. */
export function useHowWeScorePath(): string {
  return useReadOnly() ? "/how-we-score" : "/app/how-we-score";
}

/** "Signals, not guarantees. How we score" */
export function Disclaimer({ className, children }: { className?: string; children?: ReactNode }) {
  const to = useHowWeScorePath();
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {children ?? DISCLAIMER}{" "}
      <Link to={to} className="font-medium text-accent-text underline-offset-2 hover:underline">
        How we score
      </Link>
    </p>
  );
}

/** Sources that didn't answer and what that means for the verdict. Renders nothing when all answered. */
export function MissingSources({ notices, className }: { notices: string[]; className?: string }) {
  if (notices.length === 0) return null;
  return (
    <ul className={cn("grid gap-1.5", className)} aria-label="Missing data">
      {notices.map((n) => (
        <li key={n} className="flex items-start gap-2 text-sm text-foreground">
          <CircleAlert className="mt-0.5 size-4 flex-none text-down" aria-hidden />
          <span>{n}</span>
        </li>
      ))}
    </ul>
  );
}
