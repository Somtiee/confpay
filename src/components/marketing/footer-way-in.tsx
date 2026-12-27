"use client";

import Link from "next/link";
import { useVisitor } from "@/features/visitor/visitor-provider";
import { openLabel } from "./visitor-menu";

export function FooterWayIn({ className }: { className: string }) {
  const visitor = useVisitor();
  return (
    <Link href={visitor ? "/app" : "/sign-in"} className={className}>
      {visitor ? openLabel(visitor) : "Connect wallet"}
    </Link>
  );
}
