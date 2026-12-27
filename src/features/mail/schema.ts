import { z } from "zod";

export const mailRulesSchema = z.object({
  senders: z.enum(["managers", "payroll"], "Choose who may send"),
  days: z.enum(["1", "2", "3", "4", "5", "6", "7"], "Choose from 1 to 7 days"),
  note: z.string().trim().max(600, "Use 600 characters or fewer"),
});
export type MailRules = z.infer<typeof mailRulesSchema>;

/** For a form where leaving it empty is fine. */
export const optionalEmail = z.email("Enter a complete email address").max(254).or(z.literal(""));

export const invitationAddressSchema = z.object({
  address: z.email("Enter a complete email address").max(254),
});
export type InvitationAddress = z.infer<typeof invitationAddressSchema>;
