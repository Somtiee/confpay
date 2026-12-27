"use client";

import { ArrowRight, LayoutDashboard, Wallet } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useVisitor } from "@/features/visitor/visitor-provider";
import { cn } from "@/lib/utils";
import { openLabel } from "./visitor-menu";

/**
 * The way in, wherever it appears. Connecting itself happens on the sign-in page. Someone who is
 * signed in already gets the way back to their workspace instead.
 */
export function WalletConnectionButton({
  className,
  size = "lg",
  variant = "accent",
  arrow = true,
  ...props
}: Omit<ComponentProps<typeof Button>, "asChild" | "children"> & { arrow?: boolean }) {
  const visitor = useVisitor();
  return (
    <Button
      asChild
      variant={variant}
      size={size}
      className={cn("group", className)}
      data-way-in={visitor === undefined ? "asking" : undefined}
      {...props}
    >
      <Link href={visitor ? "/app" : "/sign-in"}>
        {visitor ? (
          <>
            <LayoutDashboard aria-hidden /> {openLabel(visitor)}
          </>
        ) : (
          <>
            <Wallet aria-hidden /> Connect wallet
          </>
        )}
        {arrow ? <ArrowRight aria-hidden className="group-hover:translate-x-0.5" /> : null}
      </Link>
    </Button>
  );
}
