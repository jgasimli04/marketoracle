/**
 * Simple vs detailed report view. Simple (the default) keeps the report to numbers
 * and short summaries; detailed adds the charts. The choice is remembered per browser.
 */
import { createContext, useContext, useId, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";

const KEY = "mo-report-detailed";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function setDetailed(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // Storage blocked (e.g. some embedded contexts): the toggle still works for this page.
  }
  memory = on;
  listeners.forEach((l) => l());
}

let memory: boolean | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when the merchant has chosen the detailed view. Always false during SSR. */
export function useDetailedView(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => memory ?? (memory = read()),
    () => false,
  );
}

/**
 * True on the public share page: hides everything that needs the merchant's
 * session (tracking, writing to products, sharing, PDF export).
 */
export const ReadOnlyContext = createContext(false);
export const useReadOnly = () => useContext(ReadOnlyContext);

/** The row above a report: report actions on the left, the charts switch on the right. */
export function ReportViewToggle({ className, children }: { className?: string; children?: ReactNode }) {
  const detailed = useDetailedView();
  const id = useId();
  return (
    <div className={cn("col-span-12 flex flex-wrap items-center justify-between gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium text-muted-foreground">
          Detailed charts
        </label>
        <Switch id={id} checked={detailed} onCheckedChange={setDetailed} />
      </div>
    </div>
  );
}
