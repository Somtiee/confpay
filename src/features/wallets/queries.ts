import "server-only";
import { requireSupabase } from "@/server/supabase/client";

export async function getPersonalWallet(userId: string): Promise<string | null> {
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
