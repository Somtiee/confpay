import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** A titled group of settings: the explanation beside its controls when there is room. */
export function SettingsSection({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
  /** For links straight to it. */
  id?: string;
}) {
  return (
    <section
      id={id}
      className="grid scroll-mt-24 gap-5 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[1fr_1.6fr] md:gap-10"
    >
      <div>
        <h2 className="text-heading">{title}</h2>
        <div className="mt-2 text-sm text-muted-foreground">{description}</div>
      </div>
      <Card className="p-5 sm:p-6">{children}</Card>
    </section>
  );
}
