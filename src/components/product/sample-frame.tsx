import { FlaskConical } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The mark on anything invented: sample people, sample amounts, payments that never happened. */
export function SampleTag({
  children = "Simulated with sample data",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border sample-edge bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground",
        className,
      )}
    >
      <FlaskConical aria-hidden className="size-3 shrink-0" />
      {children}
    </span>
  );
}

/**
 * Holds a working piece of the interface that runs on invented data, and says so in its title bar.
 * The dashed edge is only ever used for this, so nothing inside can pass for a real record.
 */
export function SampleFrame({
  title,
  note,
  action,
  children,
  className,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border sample-edge bg-surface shadow-raised">
      <figcaption className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-subtle px-4 py-2.5 sm:px-5">
        <span className="mr-auto text-sm font-semibold">{title}</span>
        {action}
        <SampleTag>{note}</SampleTag>
      </figcaption>
      <div className={className}>{children}</div>
    </figure>
  );
}
