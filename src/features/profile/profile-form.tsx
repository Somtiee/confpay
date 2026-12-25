"use client";

import { fieldError, ServerForm } from "@/components/server-form";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/components/ui/toast";
import type { CountryOption } from "@/lib/countries";
import { saveProfile } from "./actions";
import { type PersonInput, personSchema } from "./schema";

export function ProfileForm({
  defaultValues,
  countries,
  welcoming = false,
}: {
  defaultValues: PersonInput;
  countries: CountryOption[];
  /** Part of the employee onboarding, so it continues to the next step. */
  welcoming?: boolean;
}) {
  const toast = useToast();
  return (
    <ServerForm
      schema={personSchema}
      defaultValues={defaultValues}
      action={(values) => saveProfile(welcoming, values)}
      onSuccess={() => toast({ tone: "success", title: "Changes saved" })}
      submitLabel={welcoming ? "Continue" : "Save changes"}
      pendingLabel="Saving…"
      compact={!welcoming}
    >
      {(form) => (
        <>
          <Field
            label="Full name"
            autoComplete="name"
            hint="As it should appear on your payslips"
            error={fieldError(form, "fullName")}
            {...form.register("fullName")}
          />
          <Field
            label="What should we call you? (optional)"
            autoComplete="nickname"
            error={fieldError(form, "preferredName")}
            {...form.register("preferredName")}
          />
          <NativeSelect
            label="Country you live in"
            placeholder="Choose a country"
            autoComplete="country"
            options={countries}
            error={fieldError(form, "country")}
            {...form.register("country")}
          />
        </>
      )}
    </ServerForm>
  );
}
