"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { signIn } from "./actions";
import { type SignInInput, signInSchema } from "./schema";

export function SignInForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const result = await signIn(values);
      // On success the action redirects, and there is no result.
      if (result && !result.ok) setError("root", { message: result.message });
    } catch (error) {
      // Next.js signals the redirect by throwing; it has to pass through.
      if (error instanceof Error && "digest" in error) throw error;
      setError("root", { message: "We could not reach CONFPAY. Check your connection." });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {errors.root ? (
        <Alert role="alert" variant="danger">
          {errors.root.message}
        </Alert>
      ) : null}
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
