import { cn } from "@/lib/utils";

const SIZES = {
  sm: "size-8 rounded-sm text-xs",
  md: "size-11 rounded-md text-sm",
  lg: "size-16 rounded-lg text-xl",
};

/** Initials on a tile, never a stock photo. An address gets the characters after 0x. */
export function Avatar({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const initials = name.startsWith("0x")
    ? name.slice(2, 4)
    : name
        .split(/\s+/)
        .map((part) => part[0])
        .slice(0, 2)
        .join("");
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center border bg-[linear-gradient(160deg,var(--accent-soft),var(--muted))] font-display font-semibold text-accent-text uppercase",
        SIZES[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** A person in a list. */
export function Person({ name, detail }: { name: string; detail?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        {detail ? (
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        ) : null}
      </span>
    </span>
  );
}
