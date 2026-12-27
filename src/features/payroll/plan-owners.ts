import "server-only";
import { runsWorkforce } from "@/features/access/roles";
import { getMembers, memberName } from "@/features/people/queries";

/** Whoever may look after a plan, as options to choose from. The database checks the choice. */
export const getPlanOwners = async (organisationId: string) =>
  (await getMembers(organisationId, "employer"))
    .filter(({ role }) => runsWorkforce(role))
    .map((member) => ({ value: member.userId, label: memberName(member) }));
