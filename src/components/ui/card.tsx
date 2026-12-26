import type { ComponentProps, ReactNode } from "react";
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
        "panel",
        interactive &&
          "transition-[transform,box-shadow,border-color] duration-300 ease-out-soft hover:-translate-y-1 hover:border-input/50 hover:shadow-raised",
        className,
      )}
      {...props}
    />
  );
}

/** The title bar of a card. */
export function CardHeader({
  title,
  hint,
  action,
  className,
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-14 items-center justify-between gap-3 px-5 pt-3", className)}>
      <div className="min-w-0">
        <h2 className="font-sans text-sm font-semibold">{title}</h2>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}
