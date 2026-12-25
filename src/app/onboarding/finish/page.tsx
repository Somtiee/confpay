import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { completeOnboarding } from "@/features/organisation/actions";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getOpenInvitations } from "@/features/people/queries";
import { shortAddress } from "@/lib/address";
import { countryOptions } from "@/lib/countries";

export const metadata: Metadata = { title: "Finish" };

export default async function FinishStep() {
  const { organisation } = await requireOrganisationInSetup();
  const { details, payFrequency, treasury } = organisation;
  const invitations = await getOpenInvitations(details.id);
  const country = countryOptions().find(({ value }) => value === details.country)?.label;
  const frequency = PAY_FREQUENCIES.find(({ value }) => value === payFrequency)?.label;

  const summary = [
    ["Organisation", details.name],
    ["Country", country ?? "Not chosen yet"],
    ["People are paid", frequency ?? "Not chosen yet"],
    ["Team", invitations.length === 0 ? "Just you" : `${invitations.length} invited`],
    ["Treasury wallet", treasury ? shortAddress(treasury.address) : "Add it later"],
  ];

  return (
    <>
      <StepHeading title={`${details.name} is ready`}>
        Check the details, then enter your workspace. All of this can be changed in settings.
      </StepHeading>
      <dl className="divide-y rounded-lg border bg-surface text-sm">
        {summary.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-5 py-3.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <ActionButton
        variant="accent"
        className="mt-6"
        action={completeOnboarding.bind(null, details.id)}
        pendingLabel="Opening…"
      >
        Enter your workspace
      </ActionButton>
    </>
  );
}
