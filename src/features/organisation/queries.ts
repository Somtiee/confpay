import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { mustFinishSetup } from "@/features/access/access";
import { preferredOrganisation, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";

/** Everything about an organisation that its employer side may read. */
export const getOrganisation = cache(async (organisationId: string) => {
  const supabase = await requireSupabase();
  const [organisation, payroll, wallet] = await Promise.all([
    supabase.from("organisations").select().eq("id", organisationId).single(),
    supabase.from("payroll_settings").select().eq("organisation_id", organisationId).maybeSingle(),
    supabase
      .from("treasury_wallets")
      .select("address, verified_at")
      .eq("organisation_id", organisationId)
      .maybeSingle(),
  ]);
  const error = organisation.error ?? payroll.error ?? wallet.error;
  if (error) throw new Error("Could not load the organisation", { cause: error });
  return {
    details: organisation.data!,
    payFrequency: payroll.data?.pay_frequency ?? null,
    treasury: wallet.data && {
      address: wallet.data.address,
      verifiedAt: wallet.data.verified_at,
    },
  };
});

/** The organisation someone is setting up, or null when they have not created one yet. */
export async function findOrganisationInSetup() {
  const session = await requireSession();
  const preferred = await preferredOrganisation();
  const unfinished = session.memberships.filter(mustFinishSetup);
  const membership =
    unfinished.find(({ organisationId }) => organisationId === preferred) ?? unfinished[0] ?? null;
  return { session, membership };
}

export async function requireOrganisationInSetup() {
  const { session, membership } = await findOrganisationInSetup();
  if (!membership) redirect("/app");
  return { session, membership, organisation: await getOrganisation(membership.organisationId) };
}
