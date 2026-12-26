import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Avatar } from "./person";

/** Who this workspace belongs to, and the few facts everything else depends on. */
export function DashboardHeader({
  name,
  children,
  facts,
  actions,
}: {
  name: string;
  children: ReactNode;
  facts: readonly { icon: LucideIcon; label: string; value: string; attention?: boolean }[];
  actions?: ReactNode;
}) {
  return (
    <header className="animate-enter overflow-hidden stage">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-5 p-5 sm:p-7">
        <Avatar name={name} size="lg" className="shadow-raised" />
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-page break-words">{name}</h1>
          <p className="mt-1 text-muted-foreground">{children}</p>
        </div>
        {actions ? <div className="flex flex-wrap gap-2 max-sm:w-full">{actions}</div> : null}
      </div>
      <ul className="grid border-t bg-subtle/60 max-sm:divide-y sm:grid-cols-3 sm:divide-x">
        {facts.map(({ icon: Icon, label, value, attention }) => (
          <li key={label} className="flex items-center gap-3 px-5 py-3.5 sm:px-7">
            <Icon
              aria-hidden
              className={cn("size-4 shrink-0 text-muted-foreground", attention && "text-warning")}
            />
            <div className="min-w-0 text-sm">
              <span className="block text-xs text-muted-foreground">{label}</span>
              <span className="block truncate font-medium">{value}</span>
            </div>
          </li>
        ))}
      </ul>
    </header>
  );
}
