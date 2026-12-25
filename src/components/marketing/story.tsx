import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

/** Words beside a working preview. The words stay in view while a taller preview scrolls past. */
export function Story({
  title,
  children,
  preview,
  flip = false,
  className,
}: {
  title: string;
  children: ReactNode;
  preview: ReactNode;
  /** Puts the preview first on wide screens. On phones the words always lead. */
  flip?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn("grid gap-x-16 gap-y-10 lg:grid-cols-12 lg:items-start xl:gap-x-24", className)}
    >
      <div className={cn("lg:sticky lg:top-28 lg:col-span-5", flip && "lg:order-last")}>
        <h2 className="text-title">{title}</h2>
        <div className="mt-5 max-w-prose space-y-4 text-lead text-muted-foreground">{children}</div>
      </div>
      <Reveal className="min-w-0 lg:col-span-7">{preview}</Reveal>
    </section>
  );
}
