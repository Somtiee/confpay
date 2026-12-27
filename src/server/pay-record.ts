import "server-only";
import { openAllocation } from "./sealed";
import { requireSupabase } from "./supabase/client";

/*
 * What the payroll record says someone was paid. The database only gives out the caller's own, and
 * holds the parts sealed; they are opened here. This is the employer's figure: whoever shows it has
 * to say so, and must not pass it off as read from the blockchain.
 */

export type PayRecord = {
  total: bigint;
  /** Null for a payment outside payroll, which has no parts. */
  parts: { base: bigint; bonus: bigint; adjustment: bigint } | null;
  note: string | null;
};

function toRecord(row: {
  worker_id: string | null;
  sealed: string | null;
  amount: number;
  note: string | null;
}): PayRecord {
  const total = BigInt(row.amount);
  if (!row.worker_id || !row.sealed) return { total, parts: null, note: row.note };
  const parts = openAllocation(row.worker_id, row.sealed);
  // The approved total is what was paid. Parts that do not add up to it explain nothing.
  const adds = parts.base + parts.bonus + parts.adjustment === total;
  if (!adds) console.error("[pay record] parts do not add up");
  return { total, parts: adds ? parts : null, note: row.note };
}

/** For a payment to the caller, or their part of an approved run. Null when it is not theirs. */
export async function readPayRecord(
  target: { payment: string } | { runItem: string },
): Promise<PayRecord | null> {
  const { data, error } = await (
    await requireSupabase()
  ).rpc(
    "my_pay_record",
    "payment" in target ? { target_transfer: target.payment } : { target_run_item: target.runItem },
  );
  if (error) throw new Error("Could not load the payroll record", { cause: error });
  return data[0] ? toRecord(data[0]) : null;
}

/** One payslip of the caller's own. Null for one that is not theirs and one that is not there. */
export async function readPayslip(id: string) {
  const { data, error } = await (await requireSupabase()).rpc("my_payslip", { target_payslip: id });
  if (error) throw new Error("Could not load the payslip", { cause: error });
  const [row] = data;
  if (!row) return null;
  return {
    details: {
      id: row.id,
      organisationId: row.organisation_id,
      organisation: row.organisation_name,
      person: row.person,
      classification: row.classification,
      jobTitle: row.job_title,
      department: row.department,
      staffNumber: row.staff_number,
      name: row.run_name,
      kind: row.kind,
      frequency: row.frequency,
      cycleDate: row.cycle_date,
      payDate: row.pay_date,
      asset: row.asset,
      paymentId: row.transfer_id,
      hash: row.tx_hash,
      blockNumber: row.block_number,
      to: row.recipient_address,
      paidAt: row.confirmed_at,
      createdAt: row.created_at,
    },
    record: toRecord(row),
  };
}
export type PayslipDetails = NonNullable<Awaited<ReturnType<typeof readPayslip>>>["details"];
