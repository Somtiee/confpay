import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A plain label. For anything with a state, use StatusBadge. */
export function Badge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full bg-muted px-2.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
