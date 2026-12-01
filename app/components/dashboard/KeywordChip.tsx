/**
 * A keyword that re-runs the analysis on itself when clicked.
 */
import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

export function KeywordChip({
  children,
  onClick,
  disabled,
  highlight,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Filled style, for the stronger suggestions (underserved niches). */
  highlight?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex max-w-full min-h-7 items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold transition-colors",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-50",
        highlight
          ? "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80"
          : "border-border text-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      <span className="truncate">{children}</span>
    </button>
  );
}
