import { Check, CircleX, PauseCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { RUN_STEPS, type RunState, stepOf } from "./runs";

/** How far a run has come. What it shows is what the database says, and nothing ahead of that. */
export function RunProgress({ run, resumesAs }: { run: RunState; resumesAs?: RunState }) {
  const held = run.status === "paused";
  const over = run.status === "cancelled";
  const at = over ? -1 : stepOf(held && resumesAs ? resumesAs : run);
  return (
    <ol aria-label="Progress of this run" className="grid grid-cols-5 gap-1.5 sm:gap-2">
      {RUN_STEPS.map(({ label, icon: Icon }, index) => {
        const done = index < at;
        const current = index === at;
        const Mark = done ? Check : current && held ? PauseCircle : over ? CircleX : Icon;
        return (
          <li key={label} aria-current={current ? "step" : undefined}>
            <span aria-hidden className={cn("block h-1.5 overflow-hidden rounded-full bg-muted")}>
              <span
                className={cn(
                  "block h-full origin-left rounded-full transition-transform duration-700 ease-out-soft",
                  done ? "bg-success" : held ? "bg-warning" : "bg-accent",
                  done ? "scale-x-100" : current ? "scale-x-50" : "scale-x-0",
                )}
              />
            </span>
            <span
              className={cn(
                "mt-2 flex flex-col items-center gap-1 text-xs text-muted-foreground sm:flex-row sm:text-sm",
                current && "font-semibold text-foreground",
                done && "text-foreground",
              )}
            >
              <Mark
                aria-hidden
                className={cn(
                  "size-3.5 shrink-0",
                  done && "text-success",
                  current && (held ? "text-warning" : "text-accent-text"),
                )}
              />
              {label}
              {done ? <span className="sr-only">, done</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
