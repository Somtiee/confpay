import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";

export const controlStyles =
  "h-11 w-full rounded-md border border-input/70 bg-surface px-3.5 text-base transition-[border-color,box-shadow,background-color] duration-200 hover:border-input focus:border-accent focus:shadow-[0_0_0_4px_var(--glow)] focus:outline-none placeholder:text-muted-foreground aria-invalid:border-danger disabled:opacity-55 sm:text-sm";

/** A labelled text input whose hint and error are linked to the control. */
export function Field({
  label,
  hint,
  error,
  className,
  ...props
}: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className={cn(controlStyles, className)}
        {...props}
      />
      {note ? (
        <p
          id={noteId}
          key={note}
          className={cn("animate-fade-in text-sm", error ? "text-danger" : "text-muted-foreground")}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}
