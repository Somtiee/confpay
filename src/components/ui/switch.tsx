"use client";

import { Switch as Primitive } from "radix-ui";
import { useId } from "react";

/** An option that takes effect at once. In a form that is submitted, use a checkbox. */
export function Switch({
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-muted-foreground">{hint}</span> : null}
      </label>
      <Primitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative h-7 w-12 shrink-0 rounded-full border border-input bg-muted transition-colors duration-200 before:absolute before:-inset-2 data-[state=checked]:border-accent data-[state=checked]:bg-accent"
      >
        <Primitive.Thumb className="block size-5 translate-x-0.75 rounded-full bg-input shadow-raised transition-[translate,background-color] duration-200 ease-out-soft data-[state=checked]:translate-x-5.75 data-[state=checked]:bg-white" />
      </Primitive.Root>
    </div>
  );
}
