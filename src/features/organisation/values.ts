import type { Database } from "@/server/supabase/database.types";
import { type OrganisationInput, organisationSchema, type ProfileInput } from "./schema";

type Details = Database["public"]["Tables"]["organisations"]["Row"];

/** What the forms start with. Their empty value is "", the database's is null. */
export function organisationValues(details: Details | null): Partial<OrganisationInput> {
  const teamSize = organisationSchema.shape.teamSize.safeParse(details?.team_size);
  return {
    name: details?.name ?? "",
    legalName: details?.legal_name ?? "",
    ...(teamSize.success ? { teamSize: teamSize.data } : {}),
  };
}

export function profileValues(details: Details): ProfileInput {
  return {
    country: details.country ?? "",
    industry: details.industry ?? "",
    website: details.website ?? "",
  };
}
