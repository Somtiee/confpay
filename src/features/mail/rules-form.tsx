"use client";

import { useId } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { controlStyles } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { saveMailRules } from "./actions";
import { type MailRules, mailRulesSchema } from "./schema";

/** Who may have the organisation send something, when reminders go out, and a word of welcome. */
export function MailRulesForm({
  organisationId,
  rules,
  readOnly,
}: {
  organisationId: string;
  rules: MailRules;
  readOnly: boolean;
}) {
  const toast = useToast();
  const noteId = useId();
  return (
    <ServerForm
      schema={mailRulesSchema}
      defaultValues={rules}
      action={(values) => saveMailRules(organisationId, values)}
      onSuccess={() => toast({ tone: "success", title: "Saved" })}
      submitLabel="Save"
      pendingLabel="Saving…"
      readOnly={readOnly}
      compact
    >
      {(form) => (
        <>
          <ChoiceGroup
            legend="Who may send invitations, reminders and announcements by email"
            options={[
              {
                value: "managers",
                label: "Owners and administrators",
                summary: "Payroll managers can still post them in CONFPAY.",
              },
              {
                value: "payroll",
                label: "Payroll managers as well",
                summary: "Everyone who looks after the people you pay.",
              },
            ]}
            error={fieldError(form, "senders")}
            {...form.register("senders")}
          />
          <NativeSelect
            label="Remind people of their payday"
            placeholder="Choose"
            options={["1", "2", "3", "4", "5", "6", "7"].map((days) => ({
              value: days,
              label: `${days} ${days === "1" ? "day" : "days"} before`,
            }))}
            error={fieldError(form, "days")}
            {...form.register("days")}
          />
          <div className="space-y-1.5">
            <label htmlFor={noteId} className="block text-sm font-medium">
              A note in every invitation (optional)
            </label>
            <textarea
              id={noteId}
              rows={4}
              maxLength={600}
              aria-describedby={`${noteId}-hint`}
              aria-invalid={fieldError(form, "note") ? true : undefined}
              className={cn(controlStyles, "h-auto resize-y py-2.5")}
              {...form.register("note")}
            />
            <p id={`${noteId}-hint`} className="text-sm text-muted-foreground">
              {fieldError(form, "note") ??
                "For example who to ask when something is unclear. Leave out anyone's pay."}
            </p>
          </div>
        </>
      )}
    </ServerForm>
  );
}
