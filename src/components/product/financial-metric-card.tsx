import { ArrowUpRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnimatedCard } from "@/components/motion/animated-card";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";

/** One figure, what it means and, when it is part of a whole, how much of it. */
export function FinancialMetricCard({
  label,
  value,
  note,
  icon: Icon,
  href,
  share,
  index,
  attention = false,
}: {
  label: string;
  /** A count animates. Anything else, such as a ConfidentialAmount, is shown as it is. */
  value: number | ReactNode;
  note: string;
  icon: LucideIcon;
  href?: Route;
  /** 0 to 1. Drawn as a meter under the note. */
  share?: number;
  index?: number;
  /** Something here is waiting for a person. */
  attention?: boolean;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-sm bg-muted text-foreground",
              attention && "bg-accent text-accent-foreground",
            )}
          >
            <Icon aria-hidden className="size-4" />
          </span>
          {label}
        </span>
        {href ? (
          <ArrowUpRight
            aria-hidden
            className="size-4 opacity-0 transition-[opacity,transform] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        ) : null}
      </span>
      <span className="mt-4 block font-display text-[2rem] leading-none font-semibold tracking-tight tabular-nums">
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </span>
      <span className="mt-2 block text-xs text-muted-foreground">{note}</span>
      {share === undefined ? null : (
        <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full rounded-full bg-accent transition-[width] duration-700 ease-out-soft"
            style={{ width: `${Math.round(Math.min(Math.max(share, 0), 1) * 100)}%` }}
          />
        </span>
      )}
    </>
  );
  return (
    <AnimatedCard
      index={index}
      className="transition-[border-color,box-shadow] duration-300 hover:border-input/50 hover:shadow-raised"
    >
      {href ? (
        <Link href={href} className="group block h-full rounded-lg p-4 sm:p-5">
          {body}
        </Link>
      ) : (
        <div className="p-4 sm:p-5">{body}</div>
      )}
    </AnimatedCard>
  );
}
