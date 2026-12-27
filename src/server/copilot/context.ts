import "server-only";
import {
  managesOrganisation,
  type MemberRole,
  preparesPayroll,
  readsPay,
  runsWorkforce,
} from "@/features/access/roles";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { databaseHas } from "@/server/supabase/upgrade";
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
  const may = {
    prepare: preparesPayroll(role, settings),
    readPay: readsPay(role, settings),
    // The database has to know such drafts too, and is updated separately.
    write: runsWorkforce(role) && (await databaseHas("mail_messages")),
    manage: managesOrganisation(role),
  };
  return {
    organisationId,
    may,
    records: recordsFor(organisationId, may.readPay),
    references: new References(conversationId),
    file,
    said,
  };
}
