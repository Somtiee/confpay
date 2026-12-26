import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

/** The opening of a section. Put the half that carries the contrast in `lead`; it is dimmer. */
export function SectionHeading({
  lead,
  title,
  children,
  centred = false,
  className,
}: {
  lead?: string;
  title: string;
  children?: ReactNode;
  centred?: boolean;
  className?: string;
}) {
  return (
    <Reveal className={cn("max-w-3xl", centred && "mx-auto text-center", className)}>
      <h2 className="text-title">
        {lead ? <span className="text-muted-foreground">{lead} </span> : null}
        {title}
      </h2>
      {children ? (
        <p className={cn("mt-5 max-w-2xl text-lead text-muted-foreground", centred && "mx-auto")}>
          {children}
        </p>
      ) : null}
    </Reveal>
  );
}
