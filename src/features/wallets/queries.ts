import "server-only";
import { cache } from "react";
import { requireSupabase } from "@/server/supabase/client";

export type OwnWallet = { id: string; address: string; primary: boolean; contract: boolean };

/** The signed-in person's verified wallets. Nobody else can read them. */
export const getOwnWallets = cache(async (userId: string): Promise<OwnWallet[]> => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("wallets")
    .select("id, address, is_primary, kind")
    .eq("user_id", userId)
    .eq("status", "verified")
    .order("created_at");
  if (error) throw new Error("Could not load the wallets", { cause: error });
  return data.map(({ id, address, is_primary, kind }) => ({
    id,
    address,
    primary: is_primary,
    contract: kind === "smart_contract",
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
