"use server";

import { z } from "zod";
import { type ActionResult, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { type PayRecord, readPayRecord, readPayslip } from "@/server/pay-record";

const targetSchema = z.union([
  z.strictObject({ payment: z.uuid() }),
  z.strictObject({ runItem: z.uuid() }),
  z.strictObject({ payslip: z.uuid() }),
]);
export type RecordTarget = z.infer<typeof targetSchema>;

/**
 * Gives someone the amount their employer recorded for them, when they ask for it and not before.
 * The database looks up who is asking, so naming another person's payment finds nothing.
 */
export async function showPayRecord(target: RecordTarget): Promise<ActionResult<PayRecord>> {
  await requireSession();
  const parsed = targetSchema.safeParse(target);
  const none = failed("There is no payroll record of yours here.");
  if (!parsed.success) return none;
  const record =
    "payslip" in parsed.data
      ? (await readPayslip(parsed.data.payslip))?.record
      : await readPayRecord(parsed.data);
  return record ? { ok: true, data: record } : none;
}
