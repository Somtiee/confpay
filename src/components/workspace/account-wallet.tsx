import { Wallet } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { shortAddress } from "@/lib/address";

/** The wallet someone is signed in with, leading to their account. */
export function AccountWallet({ address, href }: { address: string; href: Route }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={href} aria-label={`Signed in with ${shortAddress(address)}. Open your account`}>
        <Wallet aria-hidden />
        <span className="font-mono max-sm:sr-only">{shortAddress(address)}</span>
      </Link>
    </Button>
  );
}
