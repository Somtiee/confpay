import { Skeleton } from "@/components/ui/skeleton";

export function PageLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-11 w-56" />
      <Skeleton className="mt-8 h-72 rounded-lg" />
    </div>
  );
}
