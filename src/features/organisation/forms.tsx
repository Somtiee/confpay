"use client";

import { fieldError, ServerForm } from "@/components/server-form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/components/ui/toast";
import { payrollToken } from "@/blockchain/network";
import type { CountryOption } from "@/lib/countries";
import { saveOrganisation, saveOrganisationProfile, savePayrollSettings } from "./actions";
import {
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
}: Omit<FormProps<OrganisationInput>, "organisationId"> & { organisationId: string | null }) {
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
        <>
          <Field
            label="Organisation name"
            autoComplete="organization"
            error={fieldError(form, "name")}
            {...form.register("name")}
          />
          <Field
            label="Legal name (optional)"
            hint="If it differs from the name above"
            error={fieldError(form, "legalName")}
            {...form.register("legalName")}
          />
          <NativeSelect
            label="People you pay"
            placeholder="Choose a size"
            options={TEAM_SIZES.map((value) => ({ value, label: value.replace("-", " to ") }))}
            error={fieldError(form, "teamSize")}
            {...form.register("teamSize")}
          />
        </>
      )}
    </ServerForm>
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
