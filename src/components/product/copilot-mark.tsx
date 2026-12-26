import { cn } from "@/lib/utils";

/** The copilot's own mark: a grid that ripples while it works and holds still when it has not. */
export function CopilotMark({
  working = false,
  className,
}: {
  working?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 grid-cols-3 place-items-center gap-0.5 rounded-sm bg-primary p-2 text-primary-foreground",
        className,
      )}
    >
      {Array.from({ length: 9 }, (_, index) => (
        <span
          key={index}
          className={cn(
            "size-full rounded-full bg-current",
            // At rest: a tick, drawn in dots.
            !working && ![2, 3, 4, 7].includes(index) && "opacity-30",
            working && "animate-breathe",
          )}
          style={
            working ? { animationDelay: `${((index % 3) + Math.floor(index / 3)) * 140}ms` } : {}
          }
        />
      ))}
    </span>
  );
}
