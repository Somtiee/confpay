"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { createOrganisation } from "./actions";
import { type OrganisationInput, organisationSchema } from "./schema";
import { submitAction } from "./submit-action";

export function OrganisationForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OrganisationInput>({
    resolver: zodResolver(organisationSchema),
    defaultValues: { name: "" },
  });

  const submit = handleSubmit(async (values) => {
    const message = await submitAction(createOrganisation(values));
    if (message) setError("root", { message });
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {errors.root ? (
        <Alert role="alert" variant="danger">
          {errors.root.message}
        </Alert>
      ) : null}
      <Field
        label="Organisation name"
        autoComplete="organization"
        hint="The people you invite will see this"
        error={errors.name?.message}
        {...register("name")}
      />
      <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Creating…" : "Create organisation"}
      </Button>
    </form>
  );
}
