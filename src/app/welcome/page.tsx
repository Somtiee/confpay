import type { Metadata } from "next";
import { StepHeading } from "@/components/step-heading";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ProfileForm } from "@/features/profile/profile-form";
import { countryOptions } from "@/lib/countries";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your profile" };

export default async function WelcomePage() {
  const { profile } = await requireSession();
  return (
    <>
      <ProgressBar label="Step 1 of 2" value={1} max={2} className="mb-8" />
      <StepHeading title="Your profile">
        Your employer sees this. Your colleagues do not.
      </StepHeading>
      <ProfileForm
        welcoming
        countries={countryOptions()}
        defaultValues={{
          fullName: profile.fullName,
          preferredName: profile.preferredName ?? "",
          country: profile.country ?? "",
        }}
      />
    </>
  );
}
