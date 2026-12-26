import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { fieldError } from "@/components/server-form";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { EMPLOYMENT_BASES, type WorkerDetails } from "./fields";

/** What an employer records about someone, for the form that adds them and the one that edits. */
export function DetailFields<Values extends FieldValues & WorkerDetails>({
  form,
  departments,
}: {
  form: UseFormReturn<Values, unknown, Values>;
  /** The ones in use, offered while typing. */
  departments: readonly string[];
}) {
  const field = (name: keyof WorkerDetails & Path<Values>) => ({
    error: fieldError(form, name),
    ...form.register(name),
  });
  return (
    <>
      <Field
        label="Full name"
        hint="Their profile name replaces this once they join"
        autoComplete="off"
        {...field("fullName" as Path<Values> & "fullName")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Job title (optional)"
          autoComplete="off"
          {...field("jobTitle" as Path<Values> & "jobTitle")}
        />
        <Field
          label="Department (optional)"
          autoComplete="off"
          list="departments"
          {...field("department" as Path<Values> & "department")}
        />
        <datalist id="departments">
          {departments.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <NativeSelect
          label="Employment basis (optional)"
          placeholder="Not recorded"
          options={EMPLOYMENT_BASES}
          {...field("employmentBasis" as Path<Values> & "employmentBasis")}
        />
        <Field
          label="Start date (optional)"
          type="date"
          {...field("startDate" as Path<Values> & "startDate")}
        />
        <Field
          label="Staff number (optional)"
          autoComplete="off"
          {...field("staffNumber" as Path<Values> & "staffNumber")}
        />
        <NativeSelect
          label="Pay cycle (optional)"
          placeholder="Same as the organisation"
          options={PAY_FREQUENCIES}
          {...field("payFrequency" as Path<Values> & "payFrequency")}
        />
      </div>
      <Field
        label="Contact email (optional)"
        hint="For your records. They never need it to sign in or to accept."
        type="email"
        autoComplete="off"
        {...field("contactEmail" as Path<Values> & "contactEmail")}
      />
    </>
  );
}
