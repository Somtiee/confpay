import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { parseTokenAmount } from "@/lib/token-amount";

/** Mirrors the check on payment_items. */
const MAX_PAYMENT = 1_000_000_000_000_000n;

/** Mirrors the check on payment_policies. Values are strings because the form uses radio buttons. */
export const policySchema = z.object({
  approvals: z.enum(["1", "2", "3"], "Choose how many people must approve"),
  requesterMayApprove: z.enum(["yes", "no"], "Choose one"),
});
export type PolicyInput = z.infer<typeof policySchema>;

/** A payment to one person. The database takes several at once; payroll will use that. */
export const paymentSchema = z.object({
  recipientId: z.uuid("Choose who to pay"),
  amount: z.string().refine((value) => {
    const amount = parseTokenAmount(value, payrollToken.decimals);
    return amount !== null && amount <= MAX_PAYMENT;
  }, "Enter an amount above zero, with up to 6 decimals"),
  reference: z.string().trim().min(1, "Say what it is for").max(120, "Use at most 120 characters"),
});
export type PaymentInput = z.infer<typeof paymentSchema>;
