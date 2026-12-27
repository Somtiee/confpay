"use client";

import { useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { fieldError, ServerForm } from "@/components/server-form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { ROLE_DETAILS } from "@/features/access/roles";
import { InvitationLink } from "@/features/people/invite-form";
import { type Added, addPeople } from "./actions";
import { DetailFields } from "./detail-fields";
import { CLASSIFICATIONS, nobody, PAY_UNITS, personSchema } from "./fields";

/** Adds one person to pay, with an invitation bound to their wallet. */
export function PersonForm({
  organisationId,
  organisationName,
  departments,
  mayReadPay,
  emails,
}: {
  organisationId: string;
  organisationName: string;
  departments: readonly string[];
  mayReadPay: boolean;
  /** Whether this person can have the invitation emailed as well. */
  emails: boolean;
}) {
  const [byEmail, setByEmail] = useState(emails);
  const [added, setAdded] = useState<Added | null>(null);
  if (added) {
    return (
      <InvitationLink
        {...added}
        organisationName={organisationName}
        onAnother={() => setAdded(null)}
      />
    );
  }
  return (
    <ServerForm
      schema={personSchema}
      defaultValues={nobody}
      action={(person) => addPeople(organisationId, [person], byEmail)}
      onSuccess={([person]) => setAdded(person!)}
      submitLabel="Create invitation"
      pendingLabel="Creating…"
      className="space-y-7"
    >
      {(form) => (
        <>
          <Field
            label="Their wallet address"
            hint="Ask them for it. It starts with 0x, and only this wallet can accept."
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="font-mono text-sm"
            error={fieldError(form, "wallet")}
            {...form.register("wallet")}
          />
          <ChoiceGroup
            legend="How do they work for you?"
            className="sm:grid-cols-2"
            options={CLASSIFICATIONS.map((option) => ({
              ...option,
              summary: ROLE_DETAILS[option.value].summary,
            }))}
            error={fieldError(form, "classification")}
            {...form.register("classification")}
          />
          <DetailFields form={form} departments={departments} />
          {emails ? (
            <Switch
              label="Email them the invitation"
              hint="If you entered an address above. Only their wallet can accept it."
              checked={byEmail}
              onCheckedChange={setByEmail}
            />
          ) : null}
          {mayReadPay ? (
            <div className="grid gap-5 rounded-md bg-subtle p-4 sm:grid-cols-2">
              <Field
                label={`Agreed pay in ${payrollToken.symbol} (optional)`}
                inputMode="decimal"
                autoComplete="off"
                error={fieldError(form, "payAmount")}
                {...form.register("payAmount")}
              />
              <NativeSelect
                label="For"
                placeholder="Choose"
                options={PAY_UNITS}
                error={fieldError(form, "payUnit")}
                {...form.register("payUnit")}
              />
              <p className="text-sm text-muted-foreground sm:col-span-2">
                Encrypted before it is stored. It is a record for your payroll team and pays nobody
                by itself.
              </p>
            </div>
          ) : null}
        </>
      )}
    </ServerForm>
  );
}
