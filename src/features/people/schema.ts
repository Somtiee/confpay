import { isAddress, zeroAddress } from "viem";
import { z } from "zod";
import { MEMBER_ROLES } from "@/features/access/roles";
import { optionalEmail } from "@/features/mail/schema";

export const walletSchema = z
  .string()
  .trim()
  .refine((value) => /^0x[0-9a-fA-F]{40}$/.test(value), "Enter an address: 0x and 40 characters")
  // Mixed case carries a checksum, which catches a mistyped character.
  .refine((value): boolean => isAddress(value), "This address has a typing mistake. Copy it again")
  .refine((value) => value !== zeroAddress, "Nobody holds this address");

export const roleSchema = z.enum(MEMBER_ROLES, "Choose a role");
export const invitationSchema = z.object({
  wallet: walletSchema,
  role: roleSchema,
  /** Where to email it, if at all. It says nothing about who may accept. */
  email: optionalEmail,
});
export type InvitationInput = z.infer<typeof invitationSchema>;
