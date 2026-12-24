import { Skeleton } from "@/components/ui/skeleton";

export default function RecipesLoading() {
  return (
    <div className="mx-auto max-w-wide px-gutter py-6 lg:px-10" aria-busy="true">
      <span className="sr-only">Rezepte werden geladen</span>
      <div className="flex items-center justify-between pt-2 pb-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-9 w-32 rounded-sm" />
      </div>
      <div className="flex flex-col divide-y divide-border border-y border-border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="py-4">
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
