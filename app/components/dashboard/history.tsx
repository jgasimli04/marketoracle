/**
 * Small display helpers shared by the History list and saved-report pages.
 */
import { Delta } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";

type Verdict = "ENTER" | "WAIT" | "AVOID";

/** Each verdict wears its theme color (--verdict-* in app.css), as the report page does. */
const VERDICT: Record<Verdict, { label: string; dir: Direction; className: string }> = {
  ENTER: {
    label: "Enter",
    dir: "strong-up",
    className:
      "text-(--verdict-enter) border-[color-mix(in_oklab,var(--verdict-enter)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-enter)_12%,transparent)]",
  },
  WAIT: {
    label: "Wait",
    dir: "flat",
    className:
      "text-(--verdict-wait) border-[color-mix(in_oklab,var(--verdict-wait)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-wait)_12%,transparent)]",
  },
  AVOID: {
    label: "Avoid",
    dir: "down",
    className:
      "text-(--verdict-avoid) border-[color-mix(in_oklab,var(--verdict-avoid)_40%,transparent)] bg-[color-mix(in_oklab,var(--verdict-avoid)_12%,transparent)]",
  },
};

export function VerdictBadge({ action }: { action: Verdict }) {
  const v = VERDICT[action] ?? VERDICT.WAIT;
  return (
    <Badge variant="outline" className={cn("gap-1.5 pl-2", v.className)}>
      <Delta dir={v.dir} size={12} className="text-current" />
      {v.label}
    </Badge>
  );
}

export { countryLabel } from "~/lib/markets";

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
