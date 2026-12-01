import * as React from "react"
import { cn } from "~/lib/utils"

/** Placeholder block. Uses --track so it reads on light, dark and hero surfaces. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("animate-pulse rounded-md bg-track motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Skeleton }
