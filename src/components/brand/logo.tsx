import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Both files are the same size. See public/brand/README.md. */
const file = { width: 414, height: 378, unoptimized: true };

/**
 * The official logo, black or white to suit the theme around it. Images load lazily, so browsers
 * fetch only the one that is displayed.
 */
export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  const imageStyles = size === "lg" ? "h-20 w-auto" : "h-12 w-auto";
  return (
    <Link href="/" className={cn("inline-flex shrink-0 items-center", className)}>
      <Image
        src="/brand/confpay-light.png"
        {...file}
        alt="CONFPAY"
        className={cn(imageStyles, "dark:hidden")}
      />
      <Image
        src="/brand/confpay-dark.png"
        {...file}
        alt="CONFPAY"
        className={cn(imageStyles, "hidden dark:block")}
      />
    </Link>
  );
}
