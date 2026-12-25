"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/utils";
import { ONBOARDING_STEPS, type OnboardingStep, stepIndex } from "./steps";

/** Where someone is in the set-up. Finished steps are links; later ones wait their turn. */
export function ProgressRail({ reached }: { reached: OnboardingStep | null }) {
  const pathname = usePathname();
  const current = ONBOARDING_STEPS.findIndex(({ id }) => pathname === `/onboarding/${id}`);
  const furthest = reached ? stepIndex(reached) : 1;
  const step = ONBOARDING_STEPS[current];

  return (
    <nav aria-label="Set-up progress">
      <div className="lg:hidden">
        <p className="mb-3 text-sm">
          <span className="font-medium">{step?.label}</span>
          <span className="text-muted-foreground">
            {" "}
            · Step {current + 1} of {ONBOARDING_STEPS.length}
          </span>
        </p>
        <ProgressBar label="Set-up progress" value={current + 1} max={ONBOARDING_STEPS.length} />
      </div>
      <ol className="hidden space-y-1 lg:block">
        {ONBOARDING_STEPS.map(({ id, label }, index) => {
          const done = index < furthest;
          const open = index > 0 && index <= furthest;
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
                  done && "border-transparent bg-success-soft text-success",
                  index === current && "border-transparent bg-accent text-accent-foreground",
                )}
              >
                {done && index !== current ? <Check className="size-3.5" /> : index + 1}
              </span>
              {label}
              {done ? <span className="sr-only">, done</span> : null}
            </>
          );
          const styles = cn(
            "flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm text-muted-foreground",
            index === current && "font-medium text-foreground",
          );
          return (
            <li key={id}>
              {open ? (
                <Link
                  href={`/onboarding/${id}` as Route}
                  aria-current={index === current ? "step" : undefined}
                  className={cn(styles, "transition-colors hover:text-foreground")}
                >
                  {content}
                </Link>
              ) : (
                <span className={styles}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
