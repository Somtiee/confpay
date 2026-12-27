import "server-only";
import { type Address, isAddressEqual } from "viem";
import { chain, payrollToken, zamaChain } from "@/blockchain/network";
import { confidentialTokenAbi, ERC7984_INTERFACE, registryAbi } from "@/blockchain/token-abi";
import type { Check, PaymentReadiness } from "@/features/payments/readiness";
import { type ActionResult, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { bulkReader, chainReader } from "@/server/chain";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { findRequest } from "./authorisation";
import { balancePointer, transactionCounts } from "./chain-record";

/*
 * What has to be true before a payment is sent, looked up now and not taken from the page. It is a
 * help for the person paying: startTransfer and the database insist on the same things again.
 */

const token = { address: payrollToken.address, abi: confidentialTokenAbi } as const;

/** Remembered for a minute once it is right. What is wrong is looked up again. */
let tokenWasRight = 0;

/** Why the configured token cannot be paid with, or null. It has to be the one Zama registered. */
export async function tokenProblem(): Promise<string | null> {
  if (Date.now() - tokenWasRight < 60_000) return null;
  const registry = { address: zamaChain.registryAddress, abi: registryAbi } as const;
  const [chainId, paused, confidential, underlying, valid] = await Promise.all([
    chainReader.getChainId(),
    chainReader.readContract({ ...token, functionName: "paused" }),
    chainReader.readContract({
      ...token,
      functionName: "supportsInterface",
      args: [ERC7984_INTERFACE],
    }),
    chainReader.readContract({ ...token, functionName: "underlying" }),
    chainReader.readContract({
      ...registry,
      functionName: "isConfidentialTokenValid",
      args: [payrollToken.address],
    }),
  ]);
  if (chainId !== chain.id) return "This site is connected to the wrong network. Nothing was sent.";
  if (paused)
    return "Zama has paused the test token. Nothing can be sent until it is running again.";
  if (!confidential || !valid || !isAddressEqual(underlying, payrollToken.underlying)) {
    return "The token this site is set up with is not the one Zama registered. Nothing was sent.";
  }
  tokenWasRight = Date.now();
  return null;
}

/**
 * Gas for one payment. The network can only be asked about a transfer of something the treasury
 * already holds; checking a freshly encrypted amount comes on top. Payments on 26 and 27 December
 * 2026 used 556,504 to 581,878, and this estimate gives about 583,000.
 */
const INPUT_CHECK_GAS = 200_000n;

async function estimateGas(from: Address, to: Address): Promise<bigint | null> {
  const held = await balancePointer(from);
  // It has never held anything, so there is nothing to pay with either.
  if (BigInt(held) === 0n) return null;
  const gas = await chainReader.estimateContractGas({
    ...token,
    functionName: "confidentialTransfer",
    args: [to, held],
    account: from,
  });
  return gas + INPUT_CHECK_GAS;
}

/** The checklist for one payment request, with the network fee. */
export async function getReadiness(requestId: string): Promise<ActionResult<PaymentReadiness>> {
  const { userId } = await requireSession();
  const intact = await findRequest(requestId);
  const { data: request } = await (
    await requireSupabase()
  )
    .from("payment_requests")
    .select("id, treasury_address, payment_items(id, recipient_address, payment_transfers(status))")
    .eq("id", requestId)
    .maybeSingle();
  if (!request) return failed("We cannot find that payment.");
  const { data: records, error } = await supabaseAdmin().rpc("payment_readiness", {
    target_user: userId,
    target_request: request.id,
  });
  if (error) {
    console.error("[payments] readiness", { code: error.code });
    return failed("We could not check this payment. Try again in a moment.");
  }

  const from = request.treasury_address as Address;
  const left = request.payment_items.filter(({ payment_transfers }) =>
    payment_transfers.every(({ status }) => ["failed", "short", "released"].includes(status)),
  );
  const changed = new Set(records.changed);
  const checks: Check[] = [
    {
      id: "signer",
      label: "You may pay",
      ok: records.signer,
      detail: records.signer
        ? "An owner has appointed you, and you are signed in with that wallet"
        : "Only the people an owner has appointed can pay",
    },
    {
      id: "approval",
      label: "Approved and signed for",
      ok:
        intact !== null &&
        records.authorised &&
        records.approved &&
        records.in_time &&
        !records.held,
      detail: !intact
        ? "The people or amounts are not the ones that were approved. Prepare it again"
        : records.held
          ? "The pay run is on hold or cancelled"
          : !records.approved
            ? "It no longer has the approvals it needs"
            : !records.authorised
              ? "It still needs a signature"
              : !records.in_time
                ? "It has expired. Prepare it again"
                : "The people and amounts are exactly those that were approved",
    },
    {
      id: "treasury",
      label: "Treasury wallet",
      ok: records.treasury,
      detail: records.treasury
        ? "The one this was approved for"
        : "It has changed since this was approved. Prepare it again",
    },
    {
      id: "recipients",
      label: "Where people are paid",
      ok: changed.size === 0,
      detail:
        changed.size === 0
          ? `${left.length} verified ${left.length === 1 ? "wallet" : "wallets"}, not changed since approval`
          : `${changed.size} ${changed.size === 1 ? "person has" : "people have"} changed their wallet. Prepare it again for them`,
    },
  ];

  try {
    const [wrong, busy, gasPrice, gasHeld, blocked, gas] = await Promise.all([
      tokenProblem(),
      transactionCounts(from),
      chainReader.getGasPrice(),
      chainReader.getBalance({ address: from }),
      Promise.all(
        [from, ...left.map(({ recipient_address }) => recipient_address as Address)].map(
          (account) =>
            bulkReader.readContract({ ...token, functionName: "isBlocked", args: [account] }),
        ),
      ).then((answers) => answers.filter(Boolean).length),
      left[0]
        ? estimateGas(from, left[0].recipient_address as Address).catch(() => "failed" as const)
        : null,
    ]);
    const perPayment = typeof gas === "bigint" ? gas * gasPrice : null;
    const total = perPayment === null ? null : perPayment * BigInt(left.length);
    checks.push(
      {
        id: "token",
        label: `${payrollToken.symbol} on ${chain.name}`,
        ok: wrong === null && blocked === 0,
        detail:
          wrong ??
          (blocked > 0
            ? "The token's owner has blocked a wallet in this payment"
            : "Zama's registered confidential test token, and it is running"),
      },
      {
        id: "queue",
        label: "Nothing else on its way",
        ok: busy.withPending === busy.mined,
        detail:
          busy.withPending === busy.mined
            ? "The treasury has no transaction waiting"
            : "The treasury has a transaction waiting. Let it finish, or speed it up in your wallet",
      },
      {
        id: "gas",
        label: "Test BNB for the fees",
        ok: gas === "failed" ? false : total === null || gasHeld >= total,
        detail:
          gas === "failed"
            ? "The network says a payment like this would fail. Check the treasury's balance"
            : total !== null && gasHeld < total
              ? "Not enough in the treasury wallet for every payment"
              : "Enough in the treasury wallet",
      },
    );
    return {
      ok: true,
      data: {
        checks,
        payments: left.length,
        fee:
          perPayment === null
            ? null
            : { each: String(perPayment), total: String(total), held: String(gasHeld) },
        neverFunded: gas === null && left.length > 0,
      },
    };
  } catch {
    checks.push({
      id: "token",
      label: chain.name,
      ok: false,
      detail: "We could not reach the network. Nothing has changed. Try again in a moment",
    });
    return { ok: true, data: { checks, payments: left.length, fee: null, neverFunded: false } };
  }
}
