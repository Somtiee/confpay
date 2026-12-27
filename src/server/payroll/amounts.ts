import "server-only";
import { type Allocation } from "@/features/payroll/allocation";
import { openAllocation, sealingConfigured } from "@/server/sealed";
import { requireSupabase } from "@/server/supabase/client";

/** Set when the amounts are there and this server cannot read them, or may not. */
export type Opened = { amounts: Map<string, Allocation>; unreadable: boolean };
const NOTHING: Opened = { amounts: new Map(), unreadable: true };

function open(rows: { id: string; worker: string; sealed: string }[]): Opened {
  try {
    return {
      amounts: new Map(rows.map(({ id, worker, sealed }) => [id, openAllocation(worker, sealed)])),
      unreadable: false,
    };
  } catch {
    console.error("[payroll] sealed amounts did not open");
    return NOTHING;
  }
}

/** What everyone in a run gets, by run item. The database gives it only to those who read pay. */
export async function openRunAmounts(
  runId: string,
  /** The worker each item belongs to, which its amount is bound to. */
  workers: ReadonlyMap<string, string>,
): Promise<Opened> {
  if (!sealingConfigured) return NOTHING;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("open_payroll_run", { target_run: runId });
  if (error) throw new Error("Could not load the amounts", { cause: error });
  return open(
    data.flatMap(({ item_id, sealed }) => {
      const worker = workers.get(item_id);
      return worker ? [{ id: item_id, worker, sealed }] : [];
    }),
  );
}

/** What everyone in a plan gets each time, by worker. */
export async function openPlanAmounts(planId: string): Promise<Opened> {
  if (!sealingConfigured) return NOTHING;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("open_payroll_plan", { target_plan: planId });
  if (error) throw new Error("Could not load the amounts", { cause: error });
  return open(data.map(({ worker_id, sealed }) => ({ id: worker_id, worker: worker_id, sealed })));
}
