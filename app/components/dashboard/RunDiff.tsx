/**
 * "Since 14 Nov: avg price −8%, 3 new sellers, verdict Wait → Enter" — shown
 * above a report when the same keyword + market was analyzed before.
 */
import { Link } from "react-router";
import { History } from "lucide-react";
import { Delta } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { Card } from "~/components/ui/card";
import { diffRuns } from "~/lib/diff";
import type { DiffItem, RunSnapshot, Tone } from "~/lib/diff";
import { cn } from "~/lib/utils";

const TONE_DIR: Record<Tone, Direction> = { good: "up", bad: "down", neutral: "flat" };

export function RunDiffCard({
  previous,
  current,
  previousId,
  className,
}: {
  previous: RunSnapshot;
  current: RunSnapshot;
  /** Links "Since …" to the earlier report. */
  previousId?: string;
  className?: string;
}) {
  const diff = diffRuns(previous, current);
  const since = new Date(diff.since).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <Card
      role="status"
      aria-label={diff.sentence}
      className={cn(
        "fade-up col-span-12 flex-row flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 shadow-card sm:px-6",
        className,
      )}
    >
      <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="text-sm font-semibold">
        Since{" "}
        {previousId ? (
          <Link to={`/app/history/${previousId}`} className="text-accent-text hover:underline">
            {since}
          </Link>
        ) : (
          since
        )}
      </span>
      {diff.items.length === 0 ? (
        <span className="text-sm text-muted-foreground">No meaningful change.</span>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {diff.items.map((item) => (
            <DiffChip key={item.key} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function DiffChip({ item }: { item: DiffItem }) {
  return (
    <li
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums",
        item.key === "verdict" && "font-bold",
      )}
    >
      <Delta dir={TONE_DIR[item.tone]} size={11} />
      {item.text}
    </li>
  );
}
