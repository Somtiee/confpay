import type { Metadata } from "next";
import { StepHeading } from "@/components/step-heading";
import { OrganisationProfileForm } from "@/features/organisation/forms";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { profileValues } from "@/features/organisation/values";
import { countryOptions } from "@/lib/countries";

export const metadata: Metadata = { title: "Profile and country" };

export default async function ProfileStep() {
  const { organisation } = await requireOrganisationInSetup();
  return (
    <>
      <StepHeading title={`Where is ${organisation.details.name} based?`}>
        Only your organisation sees this.
      </StepHeading>
      <OrganisationProfileForm
        organisationId={organisation.details.id}
        defaultValues={profileValues(organisation.details)}
        countries={countryOptions()}
        submitLabel="Continue"
      />
    </>
  );
}
