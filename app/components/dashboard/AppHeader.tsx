/**
 * Shared page header: brand lockup + in-app section links.
 */
import { NavLink } from "react-router";
import { Lockup } from "~/components/brand";
import { cn } from "~/lib/utils";

const LINKS = [
  { to: "/app", label: "Market Outlook", end: true },
  { to: "/app/agentic-fit", label: "Agentic Fit", end: false },
  { to: "/app/history", label: "History", end: false },
  { to: "/app/how-we-score", label: "How we score", end: false },
  { to: "/app/settings", label: "Settings", end: false },
];

export function AppHeader() {
  return (
    <header className="mb-6 flex items-center justify-between gap-4">
      <Lockup />
      <nav aria-label="Sections" className="flex flex-wrap justify-end gap-1">
        {LINKS.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              cn(
                "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                isActive && "bg-secondary text-foreground",
              )
            }
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
