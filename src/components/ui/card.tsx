import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  interactive = false,
  ...props
}: ComponentProps<"div"> & {
  /** Lifts on hover. Only for cards that are links or buttons. */ interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-surface shadow-card",
        interactive &&
          "transition-[transform,box-shadow,border-color] duration-300 ease-out-soft hover:-translate-y-0.5 hover:border-input/50 hover:shadow-raised",
        className,
      )}
      {...props}
    />
  );
}
