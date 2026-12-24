"use client";

import { ListPlus, Plus, ScanBarcode, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AddButton, FoodRow } from "@/components/foods/food-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ruledList } from "@/components/ui/tokens";
import { parseQuickEntry } from "@/domain/quick-entry/parse";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FoodListItem } from "@/server/services/foods";

import { useQuickAdd } from "./quick-add";
import { stashQuickEntry } from "./quick-entry-stash";
import { useFoodSearch } from "./use-food-search";

const SECTION_LABEL: Record<FoodListItem["section"], string> = {
  recent: "Zuletzt verwendet",
  frequent: "Häufig",
  favorite: "Favoriten",
  own: "Eigene",
  database: "Datenbank",
  external: "Weitere Ergebnisse (Open Food Facts)",
};

const ADDABLE: ReadonlySet<FoodListItem["section"]> = new Set(["recent", "frequent", "favorite"]);

/** How many foods a typed line names, if it reads like a list or an amount rather than a search. */
function listedFoods(query: string): number {
  const count = parseQuickEntry(query).phrases.length;
  if (count > 1) return count;
  return /^\d+([.,]\d+)?\s*[^\d\s]/.test(query) ? 1 : 0;
}

/** Keeps the runs of equal sections together, in the order the server ranked them. */
function bySection(items: FoodListItem[]) {
  const groups: { section: FoodListItem["section"]; items: FoodListItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last?.section === item.section) last.items.push(item);
    else groups.push({ section: item.section, items: [item] });
  }
  return groups;
}

export function LogSearch({
  date,
  mealId,
  quickPicks,
  aside,
}: {
  date: string;
  mealId: string;
  quickPicks: FoodListItem[];
  /** Second column on desktop; on phones it sits above the lists and gives way to search results. */
  aside?: React.ReactNode;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // Desktop: start typing right away (no virtual keyboard to pop up on fine pointers).
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);
  const search = useFoodSearch(query);
  const quickAdd = useQuickAdd(date, mealId);

  const q = query.trim();
  const items = q ? search.items : quickPicks;
  const listed = q ? listedFoods(q) : 0;
  const detailHref = (id: string) => `/log/food/${id}?date=${date}&meal=${mealId}`;
  const textHref = `/log/text?date=${date}&meal=${mealId}`;

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12">
      <div className="flex flex-col gap-2 lg:col-start-1 lg:row-start-1">
        <label className="relative block">
          <span className="sr-only">Lebensmittel suchen</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lebensmittel suchen"
            aria-keyshortcuts="/"
            autoComplete="off"
            className="h-12 w-full rounded-control border border-input bg-card pr-12 pl-11 text-body focus-ring placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Suche leeren"
              className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-control text-muted-foreground focus-ring"
            >
              <X className="size-4" />
            </button>
          )}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="secondary">
            <Link href={textHref}>
              <ListPlus aria-hidden /> Als Text
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={`/scan?date=${date}&meal=${mealId}`}>
              <ScanBarcode aria-hidden /> Barcode
            </Link>
          </Button>
        </div>
        {listed > 0 && (
          <button
            type="button"
            onClick={() => {
              stashQuickEntry(q);
              router.push(textHref);
            }}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-card border border-border bg-card px-4 py-2 text-left focus-ring hover:bg-accent"
          >
            <ListPlus aria-hidden className="size-5 shrink-0 text-primary-strong" />
            <span className="min-w-0">
              <span className="block text-headline text-primary-strong">
                {listed > 1 ? `${listed} Lebensmittel auf einmal loggen` : "Mit Menge übernehmen"}
              </span>
              <span className="block truncate text-body-sm text-muted-foreground">{q}</span>
            </span>
          </button>
        )}
      </div>

      {aside && (
        <div className={cn("min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1", q && "hidden lg:block")}>
          {aside}
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
        {search.status === "error" ? (
          <div role="alert" className="flex flex-col items-start gap-3 border-y border-border py-5">
            <p className="text-body">Suche fehlgeschlagen. Prüfe deine Verbindung.</p>
            <Button variant="secondary" onClick={search.retry}>
              Erneut versuchen
            </Button>
          </div>
        ) : search.status === "loading" && items.length === 0 ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <span className="sr-only">Suche läuft …</span>
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 border-y border-border py-5">
            <p className="text-body text-muted-foreground">
              {q ? "Nichts gefunden." : "Noch keine zuletzt verwendeten Lebensmittel. Such einfach los."}
            </p>
            {q && (
              <Button asChild variant="soft">
                <Link href={`/foods/new?name=${encodeURIComponent(q)}`}>Eigenes Lebensmittel anlegen</Link>
              </Button>
            )}
          </div>
        ) : (
          <div
            className={cn(
              "flex flex-col gap-5 transition-opacity",
              search.status === "loading" && "opacity-60",
            )}
            aria-busy={search.status === "loading"}
          >
            {bySection(items).map((group, index) => (
              <section key={`${group.section}-${index}`} aria-label={SECTION_LABEL[group.section]}>
                <h2 className="pb-1.5 text-overline text-muted-foreground">{SECTION_LABEL[group.section]}</h2>
                <ul className={ruledList}>
                  {group.items.map((item) => {
                    // Recent foods show the portion the plus adds, everything else its default serving.
                    const s = item.repeat ?? item.serving;
                    const kcal = s ? (item.per100.kcal * s.grams) / 100 : item.per100.kcal;
                    return (
                      <FoodRow
                        key={item.id}
                        href={detailHref(item.id)}
                        name={item.name}
                        meta={[
                          item.brandName,
                          `${formatNumber(kcal)} kcal · ${s?.label ?? `100 ${item.basis}`}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        action={
                          ADDABLE.has(item.section) && (
                            <AddButton
                              aria-label={`${item.name} erneut loggen`}
                              disabled={quickAdd.pendingId !== null}
                              onClick={() => quickAdd.add(item.id)}
                            >
                              {quickAdd.pendingId === item.id ? (
                                <Spinner />
                              ) : (
                                <Plus aria-hidden className="size-5" strokeWidth={2.25} />
                              )}
                            </AddButton>
                          )
                        }
                      />
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        <p className="text-center text-caption text-muted-foreground">
          Daten: Open Food Facts (ODbL), USDA FoodData Central
        </p>
      </div>
    </div>
  );
}
