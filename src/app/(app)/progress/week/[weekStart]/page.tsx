import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TopFoods } from "@/components/analytics/top-foods";
import { WeekDays } from "@/components/analytics/week-days";
import { Tagesband } from "@/components/day-band";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ruledList, textLink } from "@/components/ui/tokens";
import { computeDayBand } from "@/domain/day-band";
import { weekStartOf, type WeeklyReview } from "@/domain/weekly-review";
import { addDays, isIsoDate, todayInTimezone } from "@/lib/dates";
import { formatDateLong, formatNumber, formatWeekdayShort, formatWeightKg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getServiceContext } from "@/server/auth/context";
import { getWeeklyReview } from "@/server/services/weekly-review";

export const metadata: Metadata = { title: "Wochenrückblick" };

/** "16. bis 22. März 2026", with both months when the week crosses one. */
function weekRange(start: string, end: string): string {
  const to = formatDateLong(end, { weekday: false });
  const from = formatDateLong(start, { weekday: false });
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8))}. bis ${to}`;
  return `${start.slice(0, 4) === end.slice(0, 4) ? from.replace(/ \d{4}$/, "") : from} bis ${to}`;
}

export default async function WeekPage({ params }: PageProps<"/progress/week/[weekStart]">) {
  const { weekStart } = await params;
  if (!isIsoDate(weekStart)) notFound();
  const ctx = await getServiceContext();
  const current = weekStartOf(todayInTimezone(ctx.timezone));
  const monday = weekStartOf(weekStart);
  if (monday > current) redirect(`/progress/week/${current}`);
  if (monday !== weekStart) redirect(`/progress/week/${monday}`);
  const review = await getWeeklyReview(ctx, { weekStart });
  const hasEntries = review.days.some((d) => d.entryCount > 0);

  return (
    <Page>
      <PageHeader
        title="Wochenrückblick"
        back={{ href: "/progress", label: "Fortschritt" }}
        eyebrow={weekRange(review.weekStart, review.weekEnd) + (review.isRunning ? ", läuft noch" : "")}
        actions={
          <nav aria-label="Woche wechseln" className="flex gap-1">
            <WeekLink href={`/progress/week/${addDays(monday, -7)}`} label="Vorherige Woche">
              <ChevronLeft className="size-5" />
            </WeekLink>
            <WeekLink
              href={monday < current ? `/progress/week/${addDays(monday, 7)}` : null}
              label="Nächste Woche"
            >
              <ChevronRight className="size-5" />
            </WeekLink>
          </nav>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-section">
          {hasEntries ? (
            <Summary review={review} />
          ) : (
            <NothingLogged isRunning={review.isRunning} current={current} />
          )}
          <div className="flex flex-col gap-2">
            <WeekDays key={review.weekStart} days={review.days} mealKey={review.mealKey} />
            {hasEntries && (
              <p className="text-caption text-pretty text-muted-foreground">
                {review.mealKey.map((m, i) => `${i + 1} ${m.name}`).join(", ")}. Der Strich ist das Tagesziel.
              </p>
            )}
          </div>
          {hasEntries && (
            <>
              <Findings review={review} />
              <AverageDay review={review} />
            </>
          )}
        </div>

        {hasEntries && (
          <div className="flex min-w-0 flex-col gap-section">
            <Comparison review={review} />
            <Section title="Woraus die Woche bestand">
              <TopFoods byKcal={review.topByKcal} byProtein={review.topByProtein} />
            </Section>
          </div>
        )}
      </div>
    </Page>
  );
}

function NothingLogged({ isRunning, current }: { isRunning: boolean; current: string }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <p className="text-body text-pretty text-muted-foreground">
        {isRunning
          ? "In dieser Woche ist noch nichts eingetragen."
          : "In dieser Woche ist nichts eingetragen, deshalb gibt es nichts auszuwerten."}
      </p>
      <Link href={isRunning ? "/log" : `/progress/week/${current}`} className={textLink}>
        {isRunning ? "Essen loggen" : "Zur laufenden Woche"}
      </Link>
    </div>
  );
}

function WeekLink({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: React.ReactNode;
}) {
  const classes = "flex size-11 items-center justify-center rounded-control bg-secondary";
  if (!href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label={label}
        className={cn(classes, "text-muted-foreground opacity-40")}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(classes, "text-foreground focus-ring hover:bg-accent")}
    >
      {children}
    </Link>
  );
}

function Summary({ review }: { review: WeeklyReview }) {
  const { averages, target, isRunning } = review;
  if (!averages) {
    // Only a running week has entries without an average: all of them are from today.
    return (
      <p className="text-body text-pretty text-muted-foreground">
        Noch ist kein Tag dieser Woche abgeschlossen. Der Schnitt erscheint ab morgen.
      </p>
    );
  }
  // From the rounded figures, so that the sentence agrees with the numbers it names.
  const delta = target ? Math.round(target.kcal) - Math.round(target.budgetKcal) : null;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2.5">
        <span className="numeric text-hero text-foreground lg:text-hero-lg">
          {formatNumber(averages.kcal)}
        </span>
        <span className="text-body font-medium text-muted-foreground">kcal am Tag</span>
      </p>
      <p className="mt-1 text-body text-muted-foreground">
        {delta !== null && target
          ? Math.abs(delta) < 10
            ? `Genau beim Ziel von ${formatNumber(target.budgetKcal)} kcal. `
            : `${formatNumber(Math.abs(delta))} kcal ${delta > 0 ? "über" : "unter"} dem Ziel von ${formatNumber(target.budgetKcal)}. `
          : ""}
        Schnitt aus {formatNumber(averages.days)} {averages.days === 1 ? "Tag" : "Tagen"} mit Einträgen
        {isRunning ? ", ohne heute" : ""}.
      </p>
    </div>
  );
}

function Findings({ review }: { review: WeeklyReview }) {
  return (
    <Section title="Was auffällt">
      {review.findings.length > 0 ? (
        <ul className={ruledList}>
          {review.findings.map((finding) => (
            <li key={finding.id} className="py-3">
              <p className="font-semibold text-balance wrap-anywhere">{finding.title}</p>
              <p className="mt-0.5 text-body-sm text-pretty text-muted-foreground">{finding.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-border py-3 text-body-sm text-muted-foreground">
          {review.findingsNote}
        </p>
      )}
    </Section>
  );
}

const signed = (value: number, digits = 0) =>
  formatNumber(value, { signed: true, maxFractionDigits: digits });

function Comparison({ review }: { review: WeeklyReview }) {
  const { averages, comparison, protein, weight, elapsedDays } = review;
  if (!comparison) return null;
  const previous = comparison.previous;
  if (!averages || !previous) {
    return (
      <Section title="Gegenüber der Vorwoche">
        <p className="border-y border-border py-3 text-body-sm text-muted-foreground">
          {previous
            ? "Für einen Vergleich fehlt noch ein abgeschlossener Tag."
            : "In der Vorwoche gibt es keine Einträge zum Vergleichen."}
        </p>
      </Section>
    );
  }
  const rows: [string, string, string, string][] = (
    [
      ["Kalorien", "kcal", averages.kcal, previous.kcal],
      ["Protein", "g", averages.proteinG, previous.proteinG],
      ["Kohlenhydrate", "g", averages.carbsG, previous.carbsG],
      ["Fett", "g", averages.fatG, previous.fatG],
    ] as const
  ).map(([label, unit, now, before]) => [
    // The unit sits with the label once, so that all four columns fit a narrow phone.
    `${label} (${unit})`,
    formatNumber(now),
    formatNumber(before),
    signed(Math.round(now) - Math.round(before)),
  ]);
  if (protein && comparison.previousProtein) {
    rows.push([
      "Protein-Ziel erreicht",
      `${protein.hitDays} von ${protein.days}`,
      `${comparison.previousProtein.hitDays} von ${comparison.previousProtein.days}`,
      "",
    ]);
  }
  if (weight && weight.previousChangeKg !== null) {
    rows.push([
      "Gewichtstrend",
      formatWeightKg(weight.changeKg, { signed: true }),
      formatWeightKg(weight.previousChangeKg, { signed: true }),
      "",
    ]);
  }
  const span =
    elapsedDays >= 7
      ? "Ganze Wochen, im Schnitt pro Tag."
      : `Im Schnitt pro Tag, jeweils ${formatWeekdayShort(review.weekStart).replace(".", "")}${
          elapsedDays > 1
            ? ` bis ${formatWeekdayShort(addDays(review.weekStart, elapsedDays - 1)).replace(".", "")}`
            : ""
        }.`;

  return (
    <Section title="Gegenüber der Vorwoche" description={span}>
      <table className="w-full border-y border-border text-body-sm">
        <thead>
          <tr className="text-left text-caption text-muted-foreground">
            <th scope="col" className="py-2 font-normal">
              <span className="sr-only">Wert</span>
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Diese
            </th>
            <th scope="col" className="py-2 pl-2 text-right font-normal">
              Vorwoche
            </th>
            <th scope="col" className="py-2 pl-2 text-right font-normal">
              Differenz
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(([label, now, before, diff]) => (
            <tr key={label}>
              <th scope="row" className="py-2.5 pr-2 text-left font-medium">
                {label}
              </th>
              <td className="py-2.5 text-right font-semibold whitespace-nowrap tabular">{now}</td>
              <td className="py-2.5 pl-2 text-right whitespace-nowrap text-muted-foreground tabular">
                {before}
              </td>
              <td className="py-2.5 pl-2 text-right whitespace-nowrap tabular">{diff}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function AverageDay({ review }: { review: WeeklyReview }) {
  if (review.mealSplit.length === 0) return null;
  const geometry = computeDayBand({
    // Unrounded, so that the band adds up to the same average as the number above it.
    meals: review.mealSplit.map((m) => ({
      id: m.mealId,
      label: m.name,
      kcal: m.kcal,
      no: review.mealKey.findIndex((k) => k.mealId === m.mealId) + 1,
    })),
    targetKcal: review.target ? Math.round(review.target.budgetKcal) : null,
  });
  return (
    <Section title="Dein Durchschnittstag">
      <Tagesband
        size="md"
        geometry={geometry}
        eatenLabel="im Schnitt"
        summary={`Durchschnittstag: ${geometry.segments.map((s) => `${s.label} ${formatNumber(s.kcal)} kcal`).join(", ")}.`}
      />
    </Section>
  );
}
