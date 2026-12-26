import "server-only";
import { randomBytes } from "node:crypto";
import { bytesToHex } from "viem";
import { type ActionResult, failed } from "@/lib/action-result";
import { requireSupabase } from "@/server/supabase/client";
import { hashContents } from "./contents";

const REFUSALS: Record<string, string> = {
  not_allowed: "Your role cannot prepare payments.",
  treasury_unverified: "Register the treasury wallet first.",
  recipient_unverified: "One of these people cannot be paid now. The workforce list says why.",
  recipient_is_treasury:
    "Someone here is paid to the treasury wallet itself. They need another one.",
};

/**
 * Asks for approval to pay a list of people: the way in for anything that wants to pay someone, be
 * it one payment, a pay run or a draft the copilot made. It moves nothing. Approval, a signature
 * and the treasury's own wallet all come after, and each works from exactly this list.
 */
export async function preparePayment({
  organisationId,
  reference,
  payees,
}: {
  organisationId: string;
  reference: string;
  /** Amounts in the token's smallest unit. Addresses are looked up here, never passed in. */
  payees: readonly { userId: string; amount: bigint }[];
}): Promise<ActionResult<{ id: string }>> {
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
  if (!treasury.data) return failed(REFUSALS.treasury_unverified!);

  const addresses = new Map(wallets.data!.map((row) => [row.user_id, row.address]));
  const items = payees.flatMap(({ userId, amount }) => {
    const address = addresses.get(userId);
    return address ? [{ userId, address, amount }] : [];
  });
  if (items.length !== payees.length) return failed(REFUSALS.recipient_unverified!);

  const salt = bytesToHex(randomBytes(32));
  const { data: id, error: refused } = await supabase.rpc("request_payment", {
    target_organisation: organisationId,
    payment_reference: reference,
    payment_hash: hashContents(treasury.data.address, items, salt),
    payment_salt: salt,
    items: items.map(({ userId, address, amount }) => ({
      recipient: userId,
      address,
      amount: String(amount),
    })),
  });
  if (!refused) return { ok: true, data: { id } };
  if (!REFUSALS[refused.message]) {
    console.error("[payments] preparing failed", { code: refused.code });
  }
  return failed(REFUSALS[refused.message] ?? "We could not prepare this payment. Try again.");
}
