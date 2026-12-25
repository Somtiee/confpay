import type { ReactNode } from "react";

export function PageHeading({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-title break-words">{title}</h1>
        {children ? <p className="mt-2 text-muted-foreground">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}
