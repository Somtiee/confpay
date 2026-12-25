import Link from "next/link";
import { hasLogo } from "@/env/client";
import { cn } from "@/lib/utils";

/**
 * The official logo, black or white to suit the theme around it. The files are supplied, never
 * redrawn; until they are in public/brand the name is set as plain text.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex min-h-11 shrink-0 items-center", className)}>
      {hasLogo ? (
        <>
          {/* Lazy, so browsers fetch only the variant that is displayed. next/image would need
              the files' dimensions, and they are already optimised. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/confpay-light.webp"
            alt="CONFPAY"
            loading="lazy"
            className="h-7 w-auto dark:hidden"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/confpay-dark.webp"
            alt="CONFPAY"
            loading="lazy"
            className="hidden h-7 w-auto dark:block"
          />
        </>
      ) : (
        <span className="font-display text-lg font-semibold">CONFPAY</span>
      )}
    </Link>
  );
}
