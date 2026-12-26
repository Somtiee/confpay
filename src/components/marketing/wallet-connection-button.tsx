import { ArrowRight, Wallet } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The way in, wherever it appears. Connecting itself happens on the sign-in page. */
export function WalletConnectionButton({
  className,
  size = "lg",
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "asChild" | "children">) {
  return (
    <Button asChild variant="accent" size={size} className={cn("group", className)} {...props}>
      <Link href="/sign-in">
        <Wallet aria-hidden /> Connect wallet
        <ArrowRight aria-hidden className="group-hover:translate-x-0.5" />
      </Link>
    </Button>
  );
}
