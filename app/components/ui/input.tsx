import * as React from "react"
import { cn } from "~/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[10px] border border-input bg-card px-3.5 py-1 text-base shadow-[inset_0_1px_2px_rgba(0,11,20,0.06)] transition-[color,box-shadow,border-color,background-color] duration-200 ease-out outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-foreground/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-secondary",
        "focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:hover:border-primary",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
