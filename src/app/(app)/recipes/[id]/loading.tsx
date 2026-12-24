import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";

export default function RecipeLoading() {
  return (
    <Page className="flex flex-col gap-4 lg:max-w-content" aria-busy="true">
      <span className="sr-only">Rezept wird geladen</span>
      <div className="flex flex-col gap-3 pt-2 pb-4">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-8 w-2/3" />
      </div>
      <Skeleton className="h-64 w-full rounded-card" />
      <Skeleton className="h-40 w-full rounded-card" />
    </Page>
  );
}
