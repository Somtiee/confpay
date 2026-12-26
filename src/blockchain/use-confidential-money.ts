"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useZamaSDK } from "@zama-fhe/react-sdk";
import { useMemo } from "react";
import type { Address } from "viem";
import { useBalance } from "wagmi";
import { chain } from "./network";
import { confidentialWallet } from "./confidential-wallet";

/** The payment service for the connected wallet. See confidential-wallet.ts. */
export function useConfidentialWallet() {
  const sdk = useZamaSDK();
  return useMemo(() => confidentialWallet(sdk), [sdk]);
}

const POLL = 20_000;

/**
 * What one wallet holds. The public figures load by themselves. The confidential balance is only
 * decrypted while `reveal` is true, which takes the wallet's signature: get that with `unlock`
 * first, from a click, so that a wallet never pops up by surprise.
 */
export function useHoldings(address: Address, reveal: boolean) {
  const wallet = useConfidentialWallet();
  const client = useQueryClient();
  const key = ["holdings", address] as const;

  const gas = useBalance({ address, chainId: chain.id, query: { refetchInterval: POLL } });
  const publicBalance = useQuery({
    queryKey: [...key, "public"],
    queryFn: () => wallet.publicBalance(address),
    refetchInterval: POLL,
  });
  const pointer = useQuery({
    queryKey: [...key, "pointer"],
    queryFn: () => wallet.encryptedBalance(address),
    refetchInterval: POLL,
  });
  const balance = useQuery({
    // The pointer changes with every transfer, so a new balance is fetched exactly when there is one.
    queryKey: [...key, "balance", pointer.data],
    queryFn: () => wallet.balance(address),
    enabled: reveal && pointer.data !== undefined,
    retry: 1,
    staleTime: Infinity,
    gcTime: 0,
  });

  return {
    gas: gas.data?.value,
    publicBalance: publicBalance.data,
    /** False while it has never held anything, so there is nothing to decrypt. */
    hasConfidential: pointer.data === undefined ? undefined : BigInt(pointer.data) !== 0n,
    balance,
    unreachable: publicBalance.isError || pointer.isError || gas.isError,
    refresh: () =>
      Promise.all([client.invalidateQueries({ queryKey: key }), gas.refetch()]).then(() => {}),
  };
}
