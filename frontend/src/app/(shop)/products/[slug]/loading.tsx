import { Skeleton } from "@/components/ui/skeleton";

export default function ProductLoading() {
  return (
    <div className="container-page py-8 lg:py-12" aria-busy="true" aria-label="Loading product">
      <Skeleton className="mb-8 h-4 w-64" />
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
        <Skeleton className="aspect-[5/4] rounded-card lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-6 h-9 w-36" />
          <Skeleton className="h-4 w-20" />
          <div className="space-y-3 pt-6">
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-4 w-2/3" />)}
          </div>
          <Skeleton className="mt-8 h-13 w-full rounded-pill" />
        </div>
      </div>
    </div>
  );
}
