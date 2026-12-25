"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/components/ui/toast";
import { payrollToken } from "@/blockchain/network";
import type { CountryOption } from "@/lib/countries";
import {
  createOrganisation,
  saveOrganisation,
  saveOrganisationProfile,
  savePayrollSettings,
} from "./actions";
import {
  newOrganisationSchema,
  type OrganisationInput,
  organisationSchema,
  PAY_FREQUENCIES,
  type PayrollInput,
  payrollSchema,
  type ProfileInput,
  profileSchema,
  TEAM_SIZES,
} from "./schema";

type FormProps<Values> = {
  organisationId: string;
  defaultValues: Partial<Values>;
  submitLabel: string;
  readOnly?: boolean;
  compact?: boolean;
};

/** In onboarding these actions redirect to the next step, so this only speaks up in settings. */
function useSavedToast() {
  const toast = useToast();
  return () => toast({ tone: "success", title: "Changes saved" });
}

export function OrganisationForm({
  organisationId,
  defaultValues,
  submitLabel,
  readOnly,
  compact,
}: FormProps<OrganisationInput>) {
  const onSuccess = useSavedToast();
  return (
    <ServerForm
      schema={organisationSchema}
      defaultValues={defaultValues}
      action={(values) => saveOrganisation(organisationId, values)}
      onSuccess={onSuccess}
      submitLabel={submitLabel}
      pendingLabel="Saving…"
      readOnly={readOnly}
      compact={compact}
    >
      {(form) => (
        <OrganisationFields
          name={{ ...form.register("name"), error: fieldError(form, "name") }}
          legalName={{ ...form.register("legalName"), error: fieldError(form, "legalName") }}
          teamSize={{ ...form.register("teamSize"), error: fieldError(form, "teamSize") }}
        />
      )}
    </ServerForm>
  );
}

export function NewOrganisationForm() {
  return (
    <ServerForm
      schema={newOrganisationSchema}
      defaultValues={{ name: "", legalName: "", acceptsTerms: false }}
      action={createOrganisation}
      submitLabel="Create organisation"
      pendingLabel="Creating…"
    >
      {(form) => {
        const termsError = fieldError(form, "acceptsTerms");
        return (
          <>
            <OrganisationFields
              name={{ ...form.register("name"), error: fieldError(form, "name") }}
              legalName={{ ...form.register("legalName"), error: fieldError(form, "legalName") }}
              teamSize={{ ...form.register("teamSize"), error: fieldError(form, "teamSize") }}
            />
            <div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-accent"
                  aria-invalid={termsError ? true : undefined}
                  aria-describedby={termsError ? "terms-error" : undefined}
                  {...form.register("acceptsTerms")}
                />
                <span>
                  I accept the{" "}
                  <Link href="/terms" target="_blank" className="underline underline-offset-4">
                    testnet terms
                  </Link>
                  . I will not pay real salaries here.
                </span>
              </label>
              {termsError ? (
                <p id="terms-error" className="animate-fade-in text-sm text-danger">
                  {termsError}
                </p>
              ) : null}
            </div>
          </>
        );
      }}
    </ServerForm>
  );
}

function OrganisationFields({
  name,
  legalName,
  teamSize,
}: {
  name: Omit<ComponentProps<typeof Field>, "label">;
  legalName: Omit<ComponentProps<typeof Field>, "label">;
  teamSize: Omit<ComponentProps<typeof NativeSelect>, "label" | "placeholder" | "options">;
}) {
  return (
    <>
      <Field label="Organisation name" autoComplete="organization" {...name} />
      <Field
        label="Legal name (optional)"
        hint="If it differs from the name above"
        {...legalName}
      />
      <NativeSelect
        label="People you pay"
        placeholder="Choose a size"
        options={TEAM_SIZES.map((value) => ({ value, label: value.replace("-", " to ") }))}
        {...teamSize}
      />
    </>
  );
}

export function OrganisationProfileForm({
  organisationId,
  defaultValues,
  submitLabel,
  readOnly,
  compact,
  countries,
}: FormProps<ProfileInput> & { countries: CountryOption[] }) {
  const onSuccess = useSavedToast();
  return (
    <ServerForm
      schema={profileSchema}
      defaultValues={defaultValues}
      action={(values) => saveOrganisationProfile(organisationId, values)}
      onSuccess={onSuccess}
      submitLabel={submitLabel}
      pendingLabel="Saving…"
      readOnly={readOnly}
      compact={compact}
    >
      {(form) => (
        <>
          <NativeSelect
            label="Country"
            placeholder="Choose a country"
            autoComplete="country"
            options={countries}
            error={fieldError(form, "country")}
            {...form.register("country")}
          />
          <Field
            label="Industry (optional)"
            error={fieldError(form, "industry")}
            {...form.register("industry")}
          />
          <Field
            label="Website (optional)"
            type="url"
            placeholder="https://"
            autoComplete="url"
            error={fieldError(form, "website")}
            {...form.register("website")}
          />
        </>
      )}
    </ServerForm>
  );
}

export function PayrollSettingsForm({
  organisationId,
  defaultValues,
  submitLabel,
  readOnly,
  compact,
}: FormProps<PayrollInput>) {
  const onSuccess = useSavedToast();
  return (
    <ServerForm
      schema={payrollSchema}
      defaultValues={defaultValues}
      action={(values) => savePayrollSettings(organisationId, values)}
      onSuccess={onSuccess}
      submitLabel={submitLabel}
      pendingLabel="Saving…"
      readOnly={readOnly}
      compact={compact}
    >
      {(form) => (
        <>
          <ChoiceGroup
            legend="How often do you pay people?"
            options={PAY_FREQUENCIES}
            className="sm:grid-cols-2"
            error={fieldError(form, "payFrequency")}
            {...form.register("payFrequency")}
          />
          <div>
            <p className="mb-1.5 text-sm font-medium">Payment asset</p>
            <div className="rounded-md bg-muted px-4 py-3 text-sm">
              <p className="font-medium">{payrollToken.symbol}</p>
              <p className="text-muted-foreground">
                A confidential test token on BNB Smart Chain testnet. It has no real value, and it
                is the only asset CONFPAY supports for now.
              </p>
            </div>
          </div>
        </>
      )}
    </ServerForm>
  );
}
