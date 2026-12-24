import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";
import { ruledList } from "@/components/ui/tokens";
import { cn } from "@/lib/utils";

export default function RecipesLoading() {
  return (
    <Page aria-busy="true">
      <span className="sr-only">Rezepte werden geladen</span>
      <div className="flex items-center justify-between pt-2 pb-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-9 w-32 rounded-sm" />
      </div>
      <div className={cn(ruledList, "flex flex-col")}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="py-4">
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </Page>
  );
}
