import { cn } from "@/lib/utils";

/** Progress of something countable. For waits with no known end, use a skeleton or StatusBadge. */
export function ProgressBar({
  label,
  value,
  max,
  className,
}: {
  label: string;
  value: number;
  max: number;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn("h-1.5 overflow-hidden rounded-full bg-accent-soft", className)}
    >
      <div
        className="h-full w-full origin-left rounded-full bg-[linear-gradient(90deg,var(--accent),var(--accent-lit))] transition-transform duration-500 ease-out-soft"
        style={{ transform: `scaleX(${max > 0 ? Math.min(value / max, 1) : 0})` }}
      />
    </div>
  );
}
