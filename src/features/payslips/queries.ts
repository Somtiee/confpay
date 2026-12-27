import "server-only";
import { requireSupabase } from "@/server/supabase/client";

/** Someone's own payslips from one employer, newest first. Amounts are not in the list. */
export async function getPayslips(organisationId: string) {
  const { data, error } = await (await requireSupabase()).rpc("my_payslips", {});
  if (error) throw new Error("Could not load your payslips", { cause: error });
  return data
    .filter((row) => row.organisation_id === organisationId)
    .map((row) => ({
      id: row.id,
      name: row.run_name,
      kind: row.kind,
      frequency: row.frequency,
      cycleDate: row.cycle_date,
      payDate: row.pay_date,
    }));
}
export type PayslipSummary = Awaited<ReturnType<typeof getPayslips>>[number];
