"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { fieldError, ServerForm } from "@/components/server-form";
import { payrollToken } from "@/blockchain/network";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { requestPayment } from "./actions";
import { paymentSchema } from "./schema";

/** Asks for one payment. It then waits for approval; nothing is sent from here. */
export function PaymentForm({
  organisationId,
  payees,
}: {
  organisationId: string;
  payees: readonly { id: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <ServerForm
      schema={paymentSchema}
      defaultValues={{ recipientId: "", amount: "", reference: "" }}
      action={(values) => requestPayment(organisationId, values)}
      onSuccess={({ id }) => router.push(`/app/employer/payments/${id}` as Route)}
      submitLabel="Prepare payment"
      pendingLabel="Preparing…"
    >
      {(form) => (
        <>
          <NativeSelect
            label="Who to pay"
            placeholder="Choose a person"
            options={payees.map(({ id, label }) => ({ value: id, label }))}
            error={fieldError(form, "recipientId")}
            {...form.register("recipientId")}
          />
          <Field
            label={`Amount in ${payrollToken.symbol}`}
            inputMode="decimal"
            autoComplete="off"
            hint="Test money. It is worth nothing outside this testnet."
            error={fieldError(form, "amount")}
            {...form.register("amount")}
          />
          <Field
            label="What it is for"
            autoComplete="off"
            placeholder="December salary"
            hint="Your team and the person you pay see this. It does not go on the blockchain."
            error={fieldError(form, "reference")}
            {...form.register("reference")}
          />
        </>
      )}
    </ServerForm>
  );
}
