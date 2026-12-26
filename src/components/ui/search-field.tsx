import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./field";

/** Filters what is already on the page as it is typed. The label is for screen readers. */
export function SearchField({
  label,
  placeholder,
  value,
  onValueChange,
  className,
}: {
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn(controlStyles, "pl-10")}
      />
    </div>
  );
}
