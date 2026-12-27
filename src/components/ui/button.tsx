import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform,filter] duration-200 ease-out-soft active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 aria-disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:transition-transform [&_svg]:duration-300 [&_svg]:ease-out-soft",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground shadow-card hover:-translate-y-px hover:bg-primary/88",
        /** The one action a screen is about. Use it at most once per view. */
        accent:
          "bg-[linear-gradient(180deg,var(--accent),color-mix(in_oklab,var(--accent),black_12%))] text-accent-foreground shadow-accent hover:-translate-y-px hover:brightness-94",
        outline:
          "border border-input/45 bg-surface text-foreground shadow-card hover:-translate-y-px hover:border-input hover:bg-surface-lit",
        ghost: "hover:bg-muted",
        danger: "bg-danger-soft text-danger hover:bg-danger-soft/70",
      },
      size: { sm: "h-9 px-3.5", md: "h-11 px-5", lg: "h-13 px-7 text-base", icon: "size-11" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

/** Inside a form, a plain button submits it. Only the one that says so should. */
export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const look = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot.Root className={look} {...props} />;
  return <button type={type} className={look} {...props} />;
}
