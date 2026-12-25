import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Holds a working piece of the interface on a public page, and says that its data is invented. */
export function PreviewFrame({
  note = "Interface preview with sample data",
  children,
  className,
}: {
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className="min-w-0">
      <div className={cn("overflow-hidden rounded-lg border bg-surface shadow-raised", className)}>
        {children}
      </div>
      <figcaption className="mt-3 text-xs text-muted-foreground">{note}</figcaption>
    </figure>
  );
}
