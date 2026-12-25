"use client";

import { WalletProviders } from "@/blockchain/wallet-providers";
import { WalletSigner } from "@/blockchain/wallet-signer";
import { prepareSignIn, signIn } from "./actions";

export function SignInPanel({
  next = null,
  label = "Sign in",
}: {
  next?: string | null;
  label?: string;
}) {
  return (
    <WalletProviders>
      <WalletSigner label={label} prepare={prepareSignIn} submit={signIn.bind(null, next)} />
    </WalletProviders>
  );
}
