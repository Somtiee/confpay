import type { ReactNode } from "react";

export function StepHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-title">{title}</h1>
      <p className="mt-3 text-muted-foreground">{children}</p>
    </div>
  );
}
