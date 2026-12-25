"use client";

import { fieldError, ServerForm } from "@/components/server-form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { useToast } from "@/components/ui/toast";
import { savePolicy } from "./actions";
import { type PolicyInput, policySchema } from "./schema";

export function PolicyForm({
  organisationId,
  defaultValues,
  approvers,
  readOnly,
}: {
  organisationId: string;
  defaultValues: { approvals: string; requesterMayApprove: "yes" | "no" };
  /** How many people can approve today. */
  approvers: number;
  readOnly: boolean;
}) {
  const toast = useToast();
  return (
    <ServerForm
      schema={policySchema}
      defaultValues={defaultValues as PolicyInput}
      action={(values) => savePolicy(organisationId, values)}
      onSuccess={() => toast({ tone: "success", title: "Approval policy saved" })}
      submitLabel="Save policy"
      pendingLabel="Saving…"
      readOnly={readOnly}
      compact
    >
      {(form) => (
        <>
          <ChoiceGroup
            legend="Approvals each payment needs"
            className="grid-cols-3"
            options={["1", "2", "3"].map((value) => ({ value, label: value }))}
            error={fieldError(form, "approvals")}
            {...form.register("approvals")}
          />
          <p className="text-sm text-muted-foreground">
            Owners and administrators approve. You have {approvers} of them now.
          </p>
          <ChoiceGroup
            legend="Can someone approve a payment they prepared?"
            options={[
              { value: "yes", label: "Yes", summary: "Needed when one person runs payroll." },
              { value: "no", label: "No", summary: "Someone else always has to look." },
            ]}
            error={fieldError(form, "requesterMayApprove")}
            {...form.register("requesterMayApprove")}
          />
        </>
      )}
    </ServerForm>
  );
}
