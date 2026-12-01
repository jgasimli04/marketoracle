/**
 * Small display helpers shared by the History list and saved-report pages.
 */
import { Delta } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { Badge } from "~/components/ui/badge";

type Verdict = "ENTER" | "WAIT" | "AVOID";

const VERDICT: Record<Verdict, { label: string; dir: Direction }> = {
  ENTER: { label: "Enter", dir: "strong-up" },
  WAIT: { label: "Wait", dir: "flat" },
  AVOID: { label: "Avoid", dir: "down" },
};

export function VerdictBadge({ action }: { action: Verdict }) {
  const v = VERDICT[action] ?? VERDICT.WAIT;
  return (
    <Badge variant={action === "ENTER" ? "secondary" : "outline"} className="gap-1.5 pl-2">
      <Delta dir={v.dir} size={12} />
      {v.label}
    </Badge>
  );
}

export { countryLabel } from "~/lib/markets";

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
