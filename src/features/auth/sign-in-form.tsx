"use client";

import Link from "next/link";
import { fieldError, ServerForm } from "@/components/server-form";
import { Field } from "@/components/ui/field";
import { signIn } from "./actions";
import { signInSchema } from "./schema";

export function SignInForm({ email = "", next = null }: { email?: string; next?: string | null }) {
  return (
    <ServerForm
      schema={signInSchema}
      defaultValues={{ email, password: "" }}
      action={(values) => signIn(next, values)}
      submitLabel="Sign in"
      pendingLabel="Signing in…"
    >
      {(form) => (
        <>
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            error={fieldError(form, "email")}
            {...form.register("email")}
          />
          <div>
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              error={fieldError(form, "password")}
              {...form.register("password")}
            />
            <Link
              href="/forgot-password"
              className="mt-1 -mb-2 inline-flex min-h-9 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Forgot your password?
            </Link>
          </div>
        </>
      )}
    </ServerForm>
  );
}
