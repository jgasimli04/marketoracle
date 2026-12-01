/**
 * Three-step tour shown on a merchant's first visit: the verdict, the scores, tracking.
 * Dismissal is remembered in this browser; "How it works" reopens it.
 */
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Bell } from "lucide-react";
import { Delta, ScoreRing } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "~/components/ui/dialog";
import { cn } from "~/lib/utils";

const STORAGE_KEY = "marketoracle.tour.v1";

/** Open on first visit (client only, so SSR and hydration agree), plus a way to reopen it. */
export function useFirstRunTour() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) setOpen(true);
    } catch {
      // Storage blocked in this frame: skip the automatic tour rather than show it every visit.
    }
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, new Date().toISOString());
    } catch {
      // Nothing to do: the tour just may show again next time.
    }
  }, []);
  return { open, show: useCallback(() => setOpen(true), []), close };
}

const VERDICTS: { action: string; dir: Direction; text: string }[] = [
  { action: "ENTER", dir: "strong-up", text: "Demand is there and the risks are low. Worth testing." },
  { action: "WAIT", dir: "flat", text: "Some warning signs. Run a small test or watch it for a few weeks." },
  { action: "AVOID", dir: "down", text: "Too crowded, too risky or too little demand right now." },
];

const SCORES = [
  { label: "Demand", value: 78, hint: "How much people search for it" },
  { label: "Competition", value: 42, hint: "Higher means easier to break in" },
  { label: "Price health", value: 64, hint: "Room for a healthy margin" },
];

const STEPS: { title: string; body: string; visual: ReactNode }[] = [
  {
    title: "Every report ends in a verdict",
    body: "MarketOracle checks prices, sellers, search demand and recent news, then sums it up in one word. Open “Why this verdict” on any report to see the reasons.",
    visual: (
      <ul className="grid gap-2">
        {VERDICTS.map((v) => (
          <li key={v.action} className="flex items-start gap-3 rounded-lg bg-secondary px-3 py-2.5 text-sm">
            <span className="inline-flex w-16 flex-none items-center gap-1.5 font-bold">
              <Delta dir={v.dir} size={14} />
              {v.action}
            </span>
            <span className="text-muted-foreground">{v.text}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Scores run from 0 to 100, higher is better",
    body: "Each score reads the market from one angle, and Overall combines them. Select any score in a report to see exactly which numbers moved it up or down.",
    visual: (
      <ul className="grid grid-cols-3 gap-2">
        {SCORES.map((s) => (
          <li key={s.label} className="grid justify-items-center gap-1.5 rounded-lg bg-secondary px-2 py-3 text-center">
            <ScoreRing value={s.value} size={56} stroke={5} label={s.label} />
            <span className="text-sm font-semibold">{s.label}</span>
            <span className="text-xs text-muted-foreground">{s.hint}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Track keywords, because markets move",
    body: "A good niche today can fill up with sellers next month, and a tariff headline can change the math overnight. Press Track keyword on any report to add it to your watchlist in Settings → Alerts, then compare new runs against past ones in History.",
    visual: (
      <div className="flex items-center gap-3 rounded-lg bg-secondary px-4 py-3 text-sm">
        <span className="grid size-9 flex-none place-items-center rounded-full bg-primary text-primary-foreground">
          <Bell className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">“dog cooling mat”</span>
          <span className="block text-muted-foreground">United States</span>
        </span>
        <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold">Tracking</span>
      </div>
    ),
  },
];

export function FirstRunTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const last = step === STEPS.length - 1;
  const s = STEPS[step];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent closeLabel="Skip tour" aria-describedby="mo-tour-body">
        <p className="text-xs font-semibold tracking-wide text-accent-text uppercase tabular-nums">
          Step {step + 1} of {STEPS.length}
        </p>
        <div key={step} className="fade-up grid gap-4">
          <div className="grid gap-2 pr-6">
            <DialogTitle>{s.title}</DialogTitle>
            <DialogDescription id="mo-tour-body">{s.body}</DialogDescription>
          </div>
          {s.visual}
        </div>
        <div className="mt-2 flex items-center justify-between gap-4">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={cn("h-1.5 rounded-full transition-all", i === step ? "w-5 bg-primary" : "w-1.5 bg-border")}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={onClose}>
                Skip
              </Button>
            )}
            <Button onClick={() => (last ? onClose() : setStep(step + 1))}>{last ? "Start analyzing" : "Next"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
