import { CalendarDays } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** White on blue, so everything inside takes its colours from here instead of the theme. */
const INK = {
  "--foreground": "#ffffff",
  "--muted-foreground": "rgb(255 255 255 / 0.86)",
  "--sealed": "rgb(255 255 255 / 0.17)",
  "--sealed-ink": "rgb(255 255 255 / 0.8)",
  "--border": "rgb(255 255 255 / 0.24)",
  "--ring": "#ffffff",
} as CSSProperties;

/** The one object in the employee portal: someone's own pay, made to feel like it belongs to them. */
export function PayCard({
  label,
  amount,
  detail,
  aside,
  footer,
  className,
}: {
  label: string;
  /** A ConfidentialAmount, or words when there is no payment. */
  amount: ReactNode;
  detail: ReactNode;
  aside?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div
      style={INK}
      className={cn(
        "relative isolate flex flex-col overflow-hidden rounded-xl bg-[linear-gradient(155deg,#1f58ee,#0f43cf_58%,#0a318f)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_28px_60px_-28px_#1550ec]",
        className,
      )}
    >
      {/* The ciphertext grid the whole product is built around, set into the card like a watermark. */}
      <span
        aria-hidden
        className="absolute inset-y-0 right-0 -z-1 w-2/3 bg-[radial-gradient(rgb(255_255_255/0.5)_1px,transparent_1.6px)] [mask-image:linear-gradient(100deg,transparent_30%,black)] bg-size-[14px_14px] opacity-35"
      />
      <div className="flex-1 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="flex items-center gap-2 text-sm text-white/90">
            <CalendarDays aria-hidden className="size-4" /> {label}
          </p>
          {aside}
        </div>
        <div className="mt-8 font-display text-[clamp(1.875rem,1.4rem+2vw,2.75rem)] leading-tight font-semibold tracking-tight">
          {amount}
        </div>
        <div className="mt-2 max-w-lg text-white/90">{detail}</div>
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/20 bg-[#0a2a7d]/45 px-6 py-4 sm:px-8">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
