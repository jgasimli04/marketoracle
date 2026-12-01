/**
 * Per-source progress while an analysis streams in:
 * "✓ Shopping prices · ✓ Search demand · ◌ News sentiment · ◌ Trade alerts".
 * Each row settles on its own as the server resolves that source's promise.
 */
import { Suspense } from "react";
import { Await } from "react-router";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import type { SourceKey, SourceStatus } from "~/services/analyze.server";
import { OrakenMark } from "~/components/brand";
import { Card, CardContent } from "~/components/ui/card";
import { cn } from "~/lib/utils";

export const SOURCES: { key: SourceKey; label: string }[] = [
  { key: "shopping", label: "Shopping prices" },
  { key: "search", label: "Search demand" },
  { key: "news", label: "News sentiment" },
  { key: "alerts", label: "Trade alerts" },
];

export function AnalysisProgress({
  keyword,
  sources,
}: {
  keyword: string;
  /** Absent while the request is still being accepted: every row shows as pending. */
  sources?: Record<SourceKey, Promise<SourceStatus>>;
}) {
  return (
    <Card className="col-span-12 shadow-card" role="status" aria-live="polite" aria-label="Analysis progress">
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 items-center gap-3">
          <OrakenMark size={40} animated />
          <p className="min-w-0 text-sm font-semibold">
            Reading the market for <span className="break-words">“{keyword}”</span>
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 sm:ml-auto">
          {SOURCES.map(({ key, label }) => (
            <li key={key}>
              {sources ? (
                <Suspense fallback={<SourceRow label={label} />}>
                  <Await resolve={sources[key]} errorElement={<SourceRow label={label} status={{ ok: false, detail: "Unavailable" }} />}>
                    {(status) => <SourceRow label={label} status={status} />}
                  </Await>
                </Suspense>
              ) : (
                <SourceRow label={label} />
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function SourceRow({ label, status }: { label: string; status?: SourceStatus }) {
  const state = !status ? "pending" : status.ok ? "done" : "failed";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        state === "pending" && "text-muted-foreground",
      )}
    >
      {state === "pending" && (
        <LoaderCircle className="size-4 animate-spin text-sky motion-reduce:animate-none" aria-hidden />
      )}
      {state === "done" && (
        <span className="grid size-4 place-items-center rounded-full bg-sky text-white" aria-hidden>
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
      {state === "failed" && <CircleAlert className="size-4 text-down" aria-hidden />}
      <span>{label}</span>
      {status && <span className="text-xs font-normal text-muted-foreground tabular-nums">· {status.detail}</span>}
      <span className="sr-only">{state === "pending" ? "(loading)" : state === "failed" ? "(unavailable)" : "(done)"}</span>
    </span>
  );
}
