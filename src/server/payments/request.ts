import "server-only";
import { randomBytes } from "node:crypto";
import { bytesToHex } from "viem";
import { type ActionResult, failed } from "@/lib/action-result";
import { requireSupabase } from "@/server/supabase/client";
import { hashContents } from "./contents";

export const PAYMENT_REFUSALS: Record<string, string> = {
  not_allowed: "Your role cannot prepare payments.",
  treasury_unverified: "Register the treasury wallet first.",
  recipient_unverified: "One of these people cannot be paid now. The workforce list says why.",
  recipient_is_treasury:
    "Someone here is paid to the treasury wallet itself. They need another one.",
};

export type Payee = {
  userId: string;
  /** In the token's smallest unit. Addresses are looked up here, never passed in. */
  amount: bigint;
};

/**
 * What a payment to these people would say: where each is paid now, and the hash of it all that is
 * approved and signed for. It asks nobody and changes nothing.
 */
export async function describePayment(organisationId: string, payees: readonly Payee[]) {
  const supabase = await requireSupabase();
  const [treasury, wallets] = await Promise.all([
    supabase
      .from("treasury_wallets")
      .select("address")
      .eq("organisation_id", organisationId)
      .maybeSingle(),
    supabase
      .from("personal_wallets")
      .select("user_id, address")
      .in(
        "user_id",
        payees.map(({ userId }) => userId),
      ),
  ]);
  const error = treasury.error ?? wallets.error;
  if (error) throw new Error("Could not load the wallets", { cause: error });
  if (!treasury.data) return failed(PAYMENT_REFUSALS.treasury_unverified!);

  const addresses = new Map(wallets.data!.map((row) => [row.user_id, row.address]));
  const items = payees.flatMap(({ userId, amount }) => {
    const address = addresses.get(userId);
    return address ? [{ userId, address, amount }] : [];
  });
  if (items.length !== payees.length) return failed(PAYMENT_REFUSALS.recipient_unverified!);

  const salt = bytesToHex(randomBytes(32));
  return {
    ok: true,
    data: { items, salt, hash: hashContents(treasury.data.address, items, salt) },
  } as const;
}

/**
 * Asks for approval to pay a list of people. It moves nothing. Approval, a signature and the
 * treasury's own wallet all come after, and each works from exactly this list. A pay run goes
 * through src/server/payroll/execution.ts, which makes the same request for the whole run.
 */
export async function preparePayment({
  organisationId,
  reference,
  payees,
}: {
  organisationId: string;
  reference: string;
  payees: readonly Payee[];
}): Promise<ActionResult<{ id: string }>> {
  const described = await describePayment(organisationId, payees);
  if (!described.ok) return described;
  const { items, hash, salt } = described.data;
  const { data: id, error: refused } = await (
    await requireSupabase()
  ).rpc("request_payment", {
    target_organisation: organisationId,
    payment_reference: reference,
    payment_hash: hash,
    payment_salt: salt,
    items: items.map(({ userId, address, amount }) => ({
      recipient: userId,
      address,
      amount: String(amount),
    })),
  });
  if (!refused) return { ok: true, data: { id } };
  if (!PAYMENT_REFUSALS[refused.message]) {
    console.error("[payments] preparing failed", { code: refused.code });
  }
  return failed(
    PAYMENT_REFUSALS[refused.message] ?? "We could not prepare this payment. Try again.",
  );
}
