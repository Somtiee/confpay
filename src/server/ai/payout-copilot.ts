import "server-only";
import { z } from "zod";

/**
 * The contract between CONFPAY and whichever model powers the AI Payout Copilot.
 *
 * The copilot drafts; it never pays. It names people by worker ID, never by wallet address, and
 * returns amounts as whole base units, never as a float. The payroll service resolves IDs,
 * checks the draft against policy and totals, and a person approves it before a wallet signs.
 */
export const payoutDraftSchema = z.strictObject({
  lines: z
    .array(
      z.strictObject({
        workerId: z.uuid(),
        amount: z.string().regex(/^[1-9]\d*$/, "must be a positive whole number of base units"),
        reason: z.string().min(1).max(280),
      }),
    )
    .min(1)
    .max(200)
    .refine(
      (lines) => new Set(lines.map(({ workerId }) => workerId)).size === lines.length,
      "lists the same worker twice",
    ),
  questions: z.array(z.string().min(1).max(280)).max(10),
});

export type PayoutDraft = z.infer<typeof payoutDraftSchema>;

/** One implementation per model provider. None exists yet; see IMPLEMENTATION_STATUS.md. */
export interface PayoutCopilot {
  /** Implementations must return the output of `payoutDraftSchema.parse`. */
  draftPayouts(request: { organisationId: string; instruction: string }): Promise<PayoutDraft>;
}
