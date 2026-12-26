import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** What a list or page shows before it has content: what belongs here, and the way to add it. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  compact = false,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** For a card beside others, where a tall one would shout. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "isolate flex flex-col items-center px-6 text-center",
        compact ? "py-8" : "py-14 sm:py-16",
        className,
      )}
    >
      <span className="relative flex size-12 items-center justify-center rounded-md border bg-raised shadow-raised">
        <span
          aria-hidden
          className="absolute -inset-6 -z-1 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)]"
        />
        <Icon aria-hidden className="size-5" />
      </span>
      <h2 className={cn("mt-5", compact ? "font-sans font-semibold" : "text-heading")}>{title}</h2>
      <div className={cn("mt-1.5 max-w-md text-muted-foreground", compact && "text-sm")}>
        {children}
      </div>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
