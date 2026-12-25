import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { AppModule } from "@/config/modules";

/** Holds a module's place until it is built. Says so plainly and shows no invented data. */
export function PlannedModule({
  module,
  title = "This area is not available yet",
}: {
  module: AppModule;
  title?: string;
}) {
  return (
    <>
      <h1 className="text-title">{module.label}</h1>
      <Card className="mt-8">
        <EmptyState icon={module.icon} title={title}>
          <p>{module.summary}</p>
        </EmptyState>
      </Card>
    </>
  );
}
