import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Card } from "@/components/ui/card";
import { OwnEmail } from "@/features/contact-email/own-email";
import { completeOnboarding } from "@/features/organisation/actions";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getOpenInvitations } from "@/features/people/queries";
import { getEmailReach } from "@/features/preferences/queries";
import { shortAddress } from "@/lib/address";
import { countryOptions } from "@/lib/countries";

export const metadata: Metadata = { title: "Finish" };

export default async function FinishStep({ searchParams }: PageProps<"/onboarding/finish">) {
  const { session, organisation } = await requireOrganisationInSetup();
  const { details, payFrequency, treasury } = organisation;
  const [invitations, { ways }, { email: outcome }] = await Promise.all([
    getOpenInvitations(details.id),
    getEmailReach(),
    searchParams,
  ]);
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
      <Card className="mt-6 p-5">
        <h2 className="font-semibold">
          {session.email ? "Your own notices" : "Your own notices by email (optional)"}
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Such as a pay run that waits for your approval. You always see them in CONFPAY, and you
          keep signing in with your wallet.
        </p>
        <OwnEmail
          email={session.email}
          ways={ways}
          place="finish"
          outcome={typeof outcome === "string" ? outcome : undefined}
        />
      </Card>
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
