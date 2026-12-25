"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { registerAccount } from "./actions";
import { type RegisterInput, registerSchema } from "./schema";
import { submitAction } from "./submit-action";

export function RegisterForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    const message = await submitAction(registerAccount(values));
    if (message) setError("root", { message });
    else setSentTo(values.email);
  });

  if (sentTo) {
    return (
      <Alert role="status" variant="success">
        Check your inbox at {sentTo}. Open the link in our email to continue.
      </Alert>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {errors.root ? (
        <Alert role="alert" variant="danger">
          {errors.root.message}
        </Alert>
      ) : null}
      <Field
        label="Your name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...register("fullName")}
      />
      <Field
        label="Work email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters"
        error={errors.password?.message}
        {...register("password")}
      />
      <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
