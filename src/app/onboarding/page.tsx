import type { Route } from "next";
import { redirect } from "next/navigation";
import { requireOrganisationInSetup } from "@/features/organisation/queries";

/** Picks up where the set-up was left. */
export default async function OnboardingPage() {
  const { organisation } = await requireOrganisationInSetup();
  redirect(`/onboarding/${organisation.details.onboarding_step}` as Route);
}
