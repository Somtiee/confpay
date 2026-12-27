"use client";

import { useQuery } from "@tanstack/react-query";
import { Check as Tick, Minus, RotateCw, X } from "lucide-react";
import { formatEther } from "viem";
import { useConnection } from "wagmi";
import { chain } from "@/blockchain/network";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TreasuryBalance } from "@/features/money/treasury-balance";
import { sameAddress, shortAddress } from "@/lib/address";
import { submitAction } from "@/lib/submit-action";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { checkReadiness } from "./actions";
import type { Check, PaymentReadiness } from "./readiness";

/** Test BNB with as many decimals as such a small amount needs. */
export const formatFee = (wei: bigint | string) => {
  const value = Number(formatEther(BigInt(wei)));
  return `${value === 0 ? "0" : value.toPrecision(3).replace(/\.?0+$/, "")} test BNB`;
};

/** What the server finds when it looks everything up again. Kept fresh while it is on screen. */
export function useReadiness(requestId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["readiness", requestId],
    queryFn: async (): Promise<PaymentReadiness> => {
      const result = await submitAction(checkReadiness(requestId));
      if (!result?.ok) throw new Error(result?.message ?? "We could not check this payment.");
      return result.data;
    },
    enabled,
    staleTime: 20_000,
    refetchInterval: 60_000,
    retry: 1,
  });
}

/** Whether the wallet that has to pay is connected here, on the right network. */
export function useSigner(treasury: string) {
  const hydrated = useHydrated();
  const { address, chainId } = useConnection();
  const connected = hydrated ? address : undefined;
  const right = sameAddress(connected, treasury);
  return {
    connected,
    ready: right && chainId === chain.id,
    checks: [
      {
        id: "wallet",
        label: "Treasury wallet connected",
        ok: right,
        detail: !connected
          ? "Connect it below"
          : right
            ? "The one that pays, on this device"
            : `Your wallet is on ${shortAddress(connected)}. Switch it to ${shortAddress(treasury)}`,
      },
      {
        id: "network",
        label: "Network",
        ok: connected !== undefined && chainId === chain.id,
        detail:
          connected === undefined
            ? "Known once a wallet is connected"
            : chainId === chain.id
              ? chain.name
              : `Your wallet is on another network. Switch it to ${chain.name}`,
      },
    ] satisfies Check[],
  };
}

/** Everything that has to be true, looked up again on the server, and what it will cost. */
export function ReadinessCard({
  treasury,
  needed,
  readiness: { data, error, isFetching, refetch },
}: {
  treasury: string;
  needed: bigint;
  readiness: ReturnType<typeof useReadiness>;
}) {
  const signer = useSigner(treasury);
  const checks: Check[] = [...(data?.checks ?? []), ...signer.checks];
  const open = checks.filter(({ ok }) => !ok).length;
  return (
    <Card>
      <CardHeader
        title="Before you pay"
        hint={
          !data
            ? "Looking everything up again"
            : open === 0
              ? "Everything is in order"
              : `${open} ${open === 1 ? "thing" : "things"} to sort out first`
        }
        action={
          <Button
            variant="ghost"
            size="sm"
            disabled={isFetching}
            onClick={() => refetch()}
            className="-mr-2"
          >
            <RotateCw aria-hidden className={isFetching ? "motion-safe:animate-spin" : undefined} />
            Check again
          </Button>
        }
      />
      {error && !data ? (
        <Alert role="alert" variant="danger" className="mx-5 mt-3">
          {error.message}
        </Alert>
      ) : null}
      <ul className="grid gap-x-6 gap-y-3.5 px-5 pt-3 pb-5 text-sm sm:grid-cols-2">
        {!data && !error
          ? Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-10" />)
          : checks.map(({ id, label, ok, detail }) => {
              const pending = !ok && (id === "wallet" || id === "network") && !signer.connected;
              return (
                <li key={id} className="flex gap-3">
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                      ok
                        ? "bg-success-soft text-success"
                        : pending
                          ? "bg-muted text-muted-foreground"
                          : "bg-danger-soft text-danger",
                    )}
                  >
                    {ok ? (
                      <Tick className="size-3" strokeWidth={3} />
                    ) : pending ? (
                      <Minus className="size-3" strokeWidth={3} />
                    ) : (
                      <X className="size-3" strokeWidth={3} />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {label}
                      <span className="sr-only">{ok ? ": in order" : ": not yet"}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{detail}</span>
                  </span>
                </li>
              );
            })}
      </ul>
      <div className="grid gap-6 border-t bg-subtle/60 p-5 sm:grid-cols-2">
        {signer.ready ? (
          <TreasuryBalance address={treasury} needed={needed} />
        ) : (
          <div className="space-y-1 text-sm">
            <h2 className="font-sans font-semibold">Does the treasury hold enough?</h2>
            <p className="pt-2 text-xs text-muted-foreground">
              Its balance is encrypted. Connect the treasury wallet to open it here.
            </p>
          </div>
        )}
        <div className="space-y-1 text-sm">
          <h2 className="font-sans font-semibold">Network fee, estimated</h2>
          {data?.fee ? (
            <>
              <p className="pt-2 text-lg font-semibold tabular-nums">{formatFee(data.fee.total)}</p>
              <p className="text-xs text-muted-foreground">
                {data.payments > 1
                  ? `About ${formatFee(data.fee.each)} for each of ${data.payments} transactions. `
                  : ""}
                The treasury has {formatFee(data.fee.held)}. Your wallet shows the exact fee.
              </p>
            </>
          ) : (
            <p className="pt-2 text-xs text-muted-foreground">
              {data?.neverFunded
                ? "The treasury has no confidential balance yet. Shield test USDC first."
                : data
                  ? "The network could not give an estimate. Your wallet shows the fee."
                  : "Asking the network"}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
