import "server-only";
import { type MemberRole, preparesPayroll, readsPay } from "@/features/access/roles";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { recordsFor } from "./records";
import { References } from "./references";
import type { Attachment, ToolContext } from "./tool";

/** What one person may do and see through the copilot, from their own membership. */
export async function toolContext({
  organisationId,
  role,
  conversationId,
  file = null,
  said = "",
}: {
  organisationId: string;
  role: MemberRole;
  conversationId: string;
  file?: Attachment | null;
  said?: string;
}): Promise<ToolContext> {
  const settings = await getOrganisationSettings(organisationId);
  const may = { prepare: preparesPayroll(role, settings), readPay: readsPay(role, settings) };
  return {
    organisationId,
    may,
    records: recordsFor(organisationId, may.readPay),
    references: new References(conversationId),
    file,
    said,
  };
}
