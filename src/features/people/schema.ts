import { z } from "zod";
import { MEMBER_ROLES } from "@/features/access/roles";
import { emailSchema } from "@/features/auth/schema";

export const roleSchema = z.enum(MEMBER_ROLES, "Choose a role");
export const invitationSchema = z.object({ email: emailSchema, role: roleSchema });
export type InvitationInput = z.infer<typeof invitationSchema>;
