import "server-only";
import { openPay } from "@/server/sealed";
import { requireSupabase } from "@/server/supabase/client";

const AT_ONCE = 10;

/**
 * What each of these people has been promised as things stand today, or null when nothing is
 * recorded. The database refuses whoever may not read pay, and notes that someone looked.
 */
export async function getAgreedPay(workerIds: readonly string[], today: string) {
  const supabase = await requireSupabase();
  const found = new Map<string, { amount: bigint; unit: string } | null>();
  for (let start = 0; start < workerIds.length; start += AT_ONCE) {
    await Promise.all(
      workerIds.slice(start, start + AT_ONCE).map(async (id) => {
        const { data, error } = await supabase.rpc("open_compensation", { target_worker: id });
        if (error) throw new Error("Could not open agreed pay", { cause: error });
        const current = data.find(({ effective_from }) => effective_from <= today);
        found.set(
          id,
          current
            ? { amount: openPay(id, current.unit, current.sealed_amount), unit: current.unit }
            : null,
        );
      }),
    );
  }
  return found;
}
