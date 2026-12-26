"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { type DefaultValues, type FieldValues, useForm, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

/** A form backed by a server action: checks the fields here first, then shows what the server says. */
export function ServerForm<Values extends FieldValues, Data = undefined>({
  schema,
  defaultValues,
  action,
  onSuccess,
  submitLabel,
  pendingLabel,
  readOnly = false,
  compact = false,
  children,
  className,
}: {
  schema: z.ZodType<Values, Values>;
  defaultValues: DefaultValues<NoInfer<Values>>;
  action: (values: Values) => Promise<ActionResult<Data>>;
  /** Not called when the action redirects. */
  onSuccess?: (data: Data, form: UseFormReturn<Values, unknown, Values>) => void;
  submitLabel: string;
  pendingLabel: string;
  /** Shows the values without a way to change them. The server refuses the change regardless. */
  readOnly?: boolean;
  /** For a page with several forms, where none of the buttons is the one thing to do. */
  compact?: boolean;
  children: (form: UseFormReturn<Values, unknown, Values>) => ReactNode;
  className?: string;
}) {
  const form = useForm<Values, unknown, Values>({ resolver: zodResolver(schema), defaultValues });
  const { errors, isSubmitting } = form.formState;
  // Until the page's code has loaded, the browser would send the form by itself. Its default puts
  // every value, a salary included, in the address. So it cannot be sent before that, and "post"
  // keeps the values out of the address even if it were.
  const hydrated = useHydrated();

  const submit = form.handleSubmit(async (values) => {
    const result = await submitAction(action(values));
    if (!result) return;
    if (result.ok) onSuccess?.(result.data, form);
    else form.setError("root", { message: result.message });
  });

  return (
    <form method="post" onSubmit={submit} noValidate className={cn("space-y-5", className)}>
      {errors.root ? (
        <Alert role="alert" variant="danger">
          {errors.root.message}
        </Alert>
      ) : null}
      <fieldset disabled={readOnly} className="space-y-5">
        {children(form)}
      </fieldset>
      <div hidden={readOnly}>
        <Button
          type="submit"
          variant={compact ? "primary" : "accent"}
          className={compact ? undefined : "w-full"}
          disabled={!hydrated || isSubmitting}
        >
          {isSubmitting ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** The message under one field. */
export function fieldError<Values extends FieldValues>(
  form: UseFormReturn<Values, unknown, Values>,
  name: keyof Values & string,
): string | undefined {
  const message = form.formState.errors[name]?.message;
  return typeof message === "string" ? message : undefined;
}
