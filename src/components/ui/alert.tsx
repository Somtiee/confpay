import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const alertVariants = cva("rounded-md border bg-surface px-4 py-3 text-sm", {
  variants: { variant: { info: "", danger: "border-danger text-danger" } },
  defaultVariants: { variant: "info" },
});

/** Pass role="alert" when it appears in response to something the person did. */
export function Alert({
  className,
  variant,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div className={cn(alertVariants({ variant }), className)} {...props} />;
}
