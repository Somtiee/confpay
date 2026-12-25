import type { AppModule } from "@/config/modules";
import { Card } from "@/components/ui/card";

/** Holds a module's place until it is built. Says so plainly and shows no invented data. */
export function PlannedModule({ module }: { module: AppModule }) {
  const { label, summary, icon: Icon } = module;
  return (
    <>
      <h1 className="text-2xl">{label}</h1>
      <Card className="mt-6 flex flex-col items-start gap-4 p-6 sm:p-10">
        <Icon aria-hidden className="size-6 text-muted-foreground" />
        <p className="max-w-prose">{summary}</p>
        <p className="text-sm text-muted-foreground">This area is not available yet.</p>
      </Card>
    </>
  );
}
