import { cva, type VariantProps } from "class-variance-authority";
import { Check, Clock, LoaderCircle, type LucideIcon, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const statusVariants = cva(
  "inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "bg-muted text-muted-foreground",
        progress: "bg-accent-soft text-accent-text",
        success: "bg-success-soft text-success",
        warning: "bg-warning-soft text-warning",
        danger: "bg-danger-soft text-danger",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

type Tone = NonNullable<VariantProps<typeof statusVariants>["tone"]>;

const ICONS: Record<Tone, LucideIcon> = {
  neutral: Clock,
  progress: LoaderCircle,
  success: Check,
  warning: TriangleAlert,
  danger: X,
};

/** State is always an icon and a word as well as a colour. */
export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const Icon = ICONS[tone];
  return (
    <span className={cn(statusVariants({ tone }), className)}>
      <Icon
        aria-hidden
        strokeWidth={2.5}
        className={tone === "progress" ? "motion-safe:animate-spin" : undefined}
      />
      {children}
    </span>
  );
}
