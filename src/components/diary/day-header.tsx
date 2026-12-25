import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { addDays, type IsoDate } from "@/lib/dates";
import { formatDateLong, formatRelativeDay } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Heute", "Gestern", "Morgen" or the weekday, with the date below (the year only if it differs). */
export function dayTitle(date: IsoDate, today: IsoDate): { title: string; subtitle: string } {
  const relative = date === today || date === addDays(today, -1) || date === addDays(today, 1);
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  const short = (text: string) => (sameYear ? text.replace(/ \d{4}$/, "") : text);
  return relative
    ? { title: formatRelativeDay(date, today), subtitle: short(formatDateLong(date)) }
    : {
        title: formatDateLong(date).split(",")[0]!,
        subtitle: short(formatDateLong(date, { weekday: false })),
      };
}

export interface DayHeaderProps {
  title: string;
  subtitle: string;
  date: IsoDate;
  today: IsoDate;
  hrefFor: (date: IsoDate) => string;
  /** Days after today can be planned in the diary; activity cannot happen there. */
  allowFuture?: boolean;
  className?: string;
}

/** Page title of a dated screen with stepping back and forth through the days. */
export function DayHeader({
  title,
  subtitle,
  date,
  today,
  hrefFor,
  allowFuture = true,
  className,
}: DayHeaderProps) {
  const atEnd = !allowFuture && date >= today;
  return (
    <header
      className={cn("flex min-w-0 items-center justify-between gap-3 lg:justify-start lg:gap-6", className)}
    >
      <div className="min-w-0">
        <h1 className="text-title break-words lg:text-[2.25rem]">{title}</h1>
        <p className="text-body-sm text-muted-foreground">{subtitle}</p>
      </div>
      <nav aria-label="Tag wechseln" className="flex shrink-0 items-center gap-1">
        {date !== today && (
          <Button asChild variant="secondary" className="mr-1 px-3 text-body-sm">
            <Link href={hrefFor(today)}>Heute</Link>
          </Button>
        )}
        <IconButton asChild variant="ghost" label="Vorheriger Tag" className="rounded-control">
          <Link href={hrefFor(addDays(date, -1))}>
            <ChevronLeft />
          </Link>
        </IconButton>
        {atEnd ? (
          <IconButton variant="ghost" label="Nächster Tag" className="rounded-control" disabled>
            <ChevronRight />
          </IconButton>
        ) : (
          <IconButton asChild variant="ghost" label="Nächster Tag" className="rounded-control">
            <Link href={hrefFor(addDays(date, 1))}>
              <ChevronRight />
            </Link>
          </IconButton>
        )}
      </nav>
    </header>
  );
}
