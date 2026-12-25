import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";

/** A few options, all visible, one chosen. Native radio buttons, so arrow keys and forms work. */
export function ChoiceGroup({
  legend,
  options,
  error,
  selected,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "value"> & {
  legend: string;
  options: readonly { value: string; label: string; summary?: string }[];
  error?: string;
  /** The chosen value, when the parent holds it. Leave out for a registered form field. */
  selected?: string;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className={cn("grid gap-2", className)}>
        {options.map(({ value, label, summary }) => (
          <label
            key={value}
            className="flex cursor-pointer gap-3 rounded-md border border-input/50 bg-surface px-4 py-3 text-sm transition-colors hover:border-input has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              value={value}
              className="mt-0.5 size-4 accent-accent outline-none"
              {...(selected === undefined ? {} : { checked: value === selected })}
              {...props}
            />
            <span>
              <span className="block font-medium">{label}</span>
              {summary ? <span className="block text-muted-foreground">{summary}</span> : null}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 animate-fade-in text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
