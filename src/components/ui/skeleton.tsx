import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-shimmer rounded-md bg-muted bg-[linear-gradient(90deg,transparent_35%,var(--surface)_50%,transparent_65%)] bg-[length:200%_100%]",
        className,
      )}
      {...props}
    />
  );
}
