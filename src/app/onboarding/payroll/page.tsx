import type { Metadata } from "next";
import { StepHeading } from "@/components/step-heading";
import { PayrollSettingsForm } from "@/features/organisation/forms";
import { requireOrganisationInSetup } from "@/features/organisation/queries";

export const metadata: Metadata = { title: "Payroll preferences" };

export default async function PayrollStep() {
  const { organisation } = await requireOrganisationInSetup();
  return (
    <>
      <StepHeading title="How do you run payroll?">
        A starting point for your pay runs. You can change it in settings.
      </StepHeading>
      <PayrollSettingsForm
        organisationId={organisation.details.id}
        defaultValues={{ payFrequency: organisation.payFrequency ?? undefined }}
        submitLabel="Continue"
      />
    </>
  );
}
