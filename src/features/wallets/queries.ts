import "server-only";
import { cache } from "react";
import { requireSupabase } from "@/server/supabase/client";

export type OwnWallet = {
  id: string;
  address: string;
  primary: boolean;
  contract: boolean;
  verifiedAt: string | null;
};

/** The signed-in person's verified wallets. Nobody else can read them. */
export const getOwnWallets = cache(async (userId: string): Promise<OwnWallet[]> => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("wallets")
    .select("id, address, is_primary, kind, verified_at")
    .eq("user_id", userId)
    .eq("status", "verified")
    .order("created_at");
  if (error) throw new Error("Could not load the wallets", { cause: error });
  return data.map(({ id, address, is_primary, kind, verified_at }) => ({
    id,
    address,
    primary: is_primary,
    contract: kind === "smart_contract",
    verifiedAt: verified_at,
  }));
});

/** Where someone is paid. */
export async function getPayoutWallet(userId: string): Promise<string | null> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("personal_wallets")
    .select("address")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load the wallet", { cause: error });
  return data?.address ?? null;
}

/** Every wallet someone's pay has gone to, newest first. The current one has no end. */
export async function getPayoutHistory(userId: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payment_destination_history")
    .select("id, address, verified_at, effective_from, effective_until")
    .eq("purpose", "payout")
    .eq("user_id", userId)
    .order("id", { ascending: false })
    .limit(200);
  if (error) throw new Error("Could not load your earlier wallets", { cause: error });
  return data.map((row) => ({
    id: row.id,
    address: row.address,
    from: row.effective_from,
    until: row.effective_until,
    verifiedAt: row.verified_at,
  }));
}
