import Link from "next/link";

/** The wordmark: a payslip line with its amount sealed. */
export function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <span aria-hidden className="flex size-6 items-center justify-center rounded-sm bg-accent">
        <span className="h-1.5 w-3.5 bg-accent-foreground" />
      </span>
      CONFPAY
    </Link>
  );
}
