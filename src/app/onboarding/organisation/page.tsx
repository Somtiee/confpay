import type { Metadata } from "next";
import { StepHeading } from "@/components/step-heading";
import { NewOrganisationForm, OrganisationForm } from "@/features/organisation/forms";
import { findOrganisationInSetup, getOrganisation } from "@/features/organisation/queries";
import { organisationValues } from "@/features/organisation/values";

export const metadata: Metadata = { title: "Your organisation" };

export default async function OrganisationStep() {
  const { membership } = await findOrganisationInSetup();
  const details = membership ? (await getOrganisation(membership.organisationId)).details : null;

  return (
    <>
      <StepHeading title="Tell us about your organisation">
        Your wallet will be its owner. If you are here to be paid, do not create one: ask your
        employer to invite your wallet.
      </StepHeading>
      {details ? (
        <OrganisationForm
          organisationId={details.id}
          defaultValues={organisationValues(details)}
          submitLabel="Continue"
        />
      ) : (
        <NewOrganisationForm />
      )}
    </>
  );
}
