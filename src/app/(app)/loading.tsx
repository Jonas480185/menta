import { Skeleton } from "@/components/ui/skeleton";

/** Shaped like a page in this app: title, one wide band, then rows. No boxes that will not be there. */
export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-content px-gutter py-6 lg:max-w-wide lg:px-10 lg:py-10" aria-busy="true">
      <span className="sr-only">Wird geladen</span>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-8 h-14 w-48" />
      <Skeleton className="mt-5 h-18 w-full rounded-card" />
      <div className="mt-section space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    </main>
  );
}
