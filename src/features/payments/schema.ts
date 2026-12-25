import { z } from "zod";

/** Mirrors the check on payment_policies. Values are strings because the form uses radio buttons. */
export const policySchema = z.object({
  approvals: z.enum(["1", "2", "3"], "Choose how many people must approve"),
  requesterMayApprove: z.enum(["yes", "no"], "Choose one"),
});
export type PolicyInput = z.infer<typeof policySchema>;
