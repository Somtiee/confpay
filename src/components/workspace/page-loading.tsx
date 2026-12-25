import { Skeleton } from "@/components/ui/skeleton";

export function PageLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-6 h-44" />
    </div>
  );
}
