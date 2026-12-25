import { ChevronDown } from "lucide-react";
import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./field";

/** The browser's own select, for forms and long lists: phones show their own picker for it. */
export function NativeSelect({
  label,
  error,
  placeholder,
  options,
  className,
  ...props
}: ComponentProps<"select"> & {
  label: string;
  error?: string;
  placeholder: string;
  options: readonly { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(controlStyles, "appearance-none pr-10", className)}
          {...props}
        >
          <option value="">{placeholder}</option>
          {options.map(({ value, label: text }) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="animate-fade-in text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
