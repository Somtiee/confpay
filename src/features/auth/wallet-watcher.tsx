"use client";

import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { useConnectionEffect, useConnection } from "wagmi";
import { Button } from "@/components/ui/button";
import { sameAddress, shortAddress } from "@/lib/address";
import { signOut } from "./actions";
import { SignOutForm } from "./sign-out-form";

/**
 * Says so when the browser wallet moves to an account this person did not sign in with. The session
 * stays as it is: only a new signature changes who someone is.
 */
export function WalletWatcher({ ownWallets }: { ownWallets: readonly string[] }) {
  const { address } = useConnection();
  const [ignored, setIgnored] = useState<string | null>(null);
  useConnectionEffect({ onDisconnect: () => setIgnored(null) });

  if (!address || address === ignored || ownWallets.some((own) => sameAddress(own, address))) {
    return null;
  }
  return (
    <div role="status" className="border-b bg-warning-soft">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm sm:px-6">
        <ArrowLeftRight aria-hidden className="size-4 shrink-0 text-warning" />
        <p className="min-w-0 flex-1 basis-64">
          Your wallet is now on <span className="font-mono">{shortAddress(address)}</span>, which is
          not on this account. You are still signed in as before.
        </p>
        <div className="flex gap-1">
          <SignOutForm action={signOut}>
            <Button type="submit" variant="outline" size="sm">
              Sign in with it
            </Button>
          </SignOutForm>
          <Button variant="ghost" size="sm" onClick={() => setIgnored(address)}>
            Stay here
          </Button>
        </div>
      </div>
    </div>
  );
}
